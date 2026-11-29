import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /429|503|UNAVAILABLE|RESOURCE_EXHAUSTED|timeout/i.test(msg);
      if (!isTransient || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt - 1)));
    }
  }
  throw lastErr;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg)) {
    return {
      status: 403,
      message: 'Gemini API authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please try again shortly.',
    };
  }
  return { status: 500, message: msg || 'Gemini API request failed' };
}

const app = express();
app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
});

app.post('/api/analyze-floorplan', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
      code: 'NO_API_KEY',
    });
    return;
  }

  try {
    const { imageDataUrl, fileName, cvHints } = req.body as {
      imageDataUrl?: string;
      fileName?: string;
      cvHints?: {
        imageWidth?: number;
        imageHeight?: number;
        wallThicknessPx?: number;
        wallBoundingBoxNorm?: { x: number; y: number; width: number; height: number };
      };
    };

    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
      res.status(400).json({ error: 'imageDataUrl is required' });
      return;
    }

    const match = imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      res.status(400).json({ error: 'Invalid image data URL' });
      return;
    }
    const [, mimeType, base64Data] = match;

    const hintBlock = cvHints?.wallBoundingBoxNorm
      ? `\nComputer-Vision Pre-Scan Hints:
- Image dimensions: ${cvHints.imageWidth ?? '?'}x${cvHints.imageHeight ?? '?'} px
- Main structural wall footprint normalized bounds (0..1000): x=${cvHints.wallBoundingBoxNorm.x}, y=${cvHints.wallBoundingBoxNorm.y}, width=${cvHints.wallBoundingBoxNorm.width}, height=${cvHints.wallBoundingBoxNorm.height}`
      : '';

    const prompt = `You are an expert licensed architect and CAD floor-plan digitizer.
Analyze the attached 2D architectural floor plan image ("${fileName || 'floorplan'}") and extract EVERY structural and interior component accurately so it can be reconstructed in 2D CAD and 3D.${hintBlock}

COORDINATE SYSTEM:
- Use normalized [0..1000] image coordinates where x=0 is the left edge of the image, x=1000 is the right edge, y=0 is the top edge, and y=1000 is the bottom edge.
- Every coordinate (x, y, width, height, x1, y1, x2, y2) MUST match the exact visual location of that element in the image.
- Adjacent rooms MUST share exact edge coordinates (no accidental gaps or overlaps).

WHAT TO EXTRACT:
1. "buildingWidthMeters": Realistic physical width in meters of the overall building footprint from its leftmost exterior wall to rightmost exterior wall (e.g., 16-24m for a multi-wing ranch house, 9-14m for an apartment).
2. "rooms": Extract EVERY room, porch, garage, bathroom, laundry, closet, hallway, and open-plan zone visible in the drawing.
   - Use the exact text label shown in the plan if present (e.g. "Living Room", "Master Bedroom", "Dining Room", "Kitchen", "Covered Porch", "Garage", "Bath", "Laundry", "Closet").
   - "type" must be one of: living, bedroom, kitchen, bathroom, dining, study, hallway, balcony, garage, storage.
     * Covered Porch / Porch / Patio / Deck / Veranda -> "balcony"
     * Closet / Pantry / Utility / Laundry -> "storage"
   - "openEdges": Array of edges ("n", "s", "e", "w") where the room opens directly into an adjacent open-concept room WITHOUT a full wall (for example, between Living Room and Dining Room, or Dining Room and Kitchen). Only include edges that truly have no full dividing wall in the drawing!
3. "customWalls": Any partial interior partition walls, half-walls, or fireplace bump-outs that sit inside or along an open-plan edge (e.g., a partial wall separating Kitchen from Living Room).
4. "openings": Extract EVERY door and EVERY window accurately — NEVER confuse windows with doors!
   - "kind": "window" for double-line / hollow / glass window segments embedded in exterior walls; "door" for swing doors, bifold closet doors, double French doors, and wide garage doors.
   - "subtype": "window" | "single_door" | "double_door" | "garage_door"
   - "x", "y": exact center point on the wall in [0..1000]
   - "orientation": "horizontal" (wall runs left-right) or "vertical" (wall runs top-bottom)
   - "widthNorm": span along that wall in [0..1000] units
   - "swing": "left" or "right"
5. "furniture": Extract EVERY visible architectural fixture & furniture piece drawn in the plan at its exact position and orientation:
   - "type" must be one of: sofa, armchair, bed, single_bed, dining_table, coffee_table, tv_console, kitchen_counter, kitchen_island, fridge, stove, toilet, bathtub, shower, vanity, desk, wardrobe, washer_dryer, fireplace, plant, rug.
   - Include beds, bathtubs, showers, toilets, sinks/vanities, kitchen counters, kitchen islands, stoves, fridges, washer/dryer units, fireplaces, sofas, dining tables!
   - "rotationDeg": 0, 90, 180, or 270 (in degrees; for beds 0 means headboard at top/north, 180 headboard at bottom/south, 90 headboard at right/east, 270 headboard at left/west; for counters/vanities/toilets/stoves 0 means back against north wall).

Be thorough and geometrically consistent across every wing and room.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: {
          parts: [
            { inlineData: { mimeType, data: base64Data } },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              buildingWidthMeters: {
                type: Type.NUMBER,
                description: 'Estimated total building width in meters.',
              },
              rooms: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    type: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    width: { type: Type.NUMBER },
                    height: { type: Type.NUMBER },
                    openEdges: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['name', 'type', 'x', 'y', 'width', 'height'],
                },
              },
              customWalls: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    x1: { type: Type.NUMBER },
                    y1: { type: Type.NUMBER },
                    x2: { type: Type.NUMBER },
                    y2: { type: Type.NUMBER },
                  },
                  required: ['x1', 'y1', 'x2', 'y2'],
                },
              },
              openings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    kind: { type: Type.STRING },
                    subtype: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    orientation: { type: Type.STRING },
                    widthNorm: { type: Type.NUMBER },
                    swing: { type: Type.STRING },
                  },
                  required: ['kind', 'x', 'y', 'orientation', 'widthNorm'],
                },
              },
              furniture: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    widthNorm: { type: Type.NUMBER },
                    depthNorm: { type: Type.NUMBER },
                    rotationDeg: { type: Type.NUMBER },
                  },
                  required: ['type', 'x', 'y'],
                },
              },
            },
            required: ['buildingWidthMeters', 'rooms', 'openings'],
          },
        },
      })
    );

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);
    res.json({ result: parsed, model: MODEL_NAME });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/chat-floorplan', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
      code: 'NO_API_KEY',
    });
    return;
  }

  try {
    const { userPrompt, rooms } = req.body as {
      userPrompt?: string;
      rooms?: unknown[];
    };
    if (!userPrompt || !Array.isArray(rooms)) {
      res.status(400).json({ error: 'userPrompt and rooms are required' });
      return;
    }

    const sysPrompt = `You are an AI Architectural Floor Plan Assistant. Given the current rooms JSON and the user's request, return ONLY valid JSON with:
{
  "reply": "Short explanation of changes made",
  "rooms": [ ...updated rooms array keeping id/name/type/x/z/width/depth/floorMaterial/wallColor... ]
}`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: `${sysPrompt}\n\nCurrent rooms:\n${JSON.stringify(rooms)}\n\nUser command: ${userPrompt}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      })
    );

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);
    res.json({ result: parsed });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

 
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');

    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');

    app.use(express.static(distPath, {
      maxAge: '1d',
      index: false,
    }));

    // Express 5 requires a valid wildcard route.
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `ArchVision AI server listening on http://0.0.0.0:${PORT}`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

