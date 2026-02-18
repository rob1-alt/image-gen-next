import { NextRequest, NextResponse } from "next/server";

const REPLICATE_API_KEY = process.env.REPLICATE_API_KEY!;
const REPLICATE_MODEL   = process.env.REPLICATE_MODEL!;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

type FieldSchema = { type?: string; [k: string]: unknown };

interface ModelMeta {
  versionId:    string | null;
  inputFields:  Set<string>;
  fieldSchemas: Record<string, FieldSchema>;
}

async function getModelMeta(): Promise<ModelMeta> {
  try {
    const [owner, name] = REPLICATE_MODEL.split("/");
    const res = await fetch(`https://api.replicate.com/v1/models/${owner}/${name}`, {
      headers: { Authorization: `Bearer ${REPLICATE_API_KEY}` },
    });
    if (!res.ok) return { versionId: null, inputFields: new Set(), fieldSchemas: {} };

    const data        = await res.json();
    const latestVer   = data?.latest_version;
    const versionId   = latestVer?.id ?? null;
    const fieldSchemas: Record<string, FieldSchema> =
      latestVer?.openapi_schema?.components?.schemas?.Input?.properties ?? {};
    const inputFields = new Set<string>(Object.keys(fieldSchemas));

    return { versionId, inputFields, fieldSchemas };
  } catch {
    return { versionId: null, inputFields: new Set(), fieldSchemas: {} };
  }
}

export async function POST(req: NextRequest) {
  if (!REPLICATE_API_KEY || !REPLICATE_MODEL) {
    return NextResponse.json(
      { error: "REPLICATE_API_KEY ou REPLICATE_MODEL manquant dans .env.local" },
      { status: 500 }
    );
  }

  const body = await req.json();
  const { prompt, imageBase64, steps, guidance, width, height } = body;

  if (!prompt) {
    return NextResponse.json({ error: "Le prompt est requis." }, { status: 400 });
  }

  const { versionId, inputFields, fieldSchemas } = await getModelMeta();

  const candidate: Record<string, unknown> = {
    prompt,
    num_inference_steps: steps   ?? 8,
    guidance_scale:      guidance ?? 0,
    width:               width   ?? 1024,
    height:              height  ?? 1024,
    output_format:       "jpg",
    output_quality:      80,
  };

  // Try common image field names; respect array vs string type declared in schema
  if (imageBase64) {
    for (const key of ["image", "image_input", "input_image", "init_image", "img", "image_url"]) {
      if (inputFields.size === 0 || inputFields.has(key)) {
        const expectsArray = fieldSchemas[key]?.type === "array";
        candidate[key] = expectsArray ? [imageBase64] : imageBase64;
        break;
      }
    }
  }

  // Only send fields the model accepts
  const input: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(candidate)) {
    if (inputFields.size === 0 || inputFields.has(k)) {
      input[k] = v;
    }
  }

  // version-based models refuse the `model` field and vice-versa
  const predictionBody = versionId
    ? { version: versionId, input }
    : { model: REPLICATE_MODEL, input };

  const createRes = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      Authorization:  `Bearer ${REPLICATE_API_KEY}`,
      "Content-Type": "application/json",
      Prefer:         "wait=60",
    },
    body: JSON.stringify(predictionBody),
  });

  let prediction = await createRes.json();

  if (!createRes.ok) {
    const detail =
      typeof prediction.detail === "string"
        ? prediction.detail
        : Array.isArray(prediction.detail)
          ? prediction.detail.map((d: { msg?: string }) => d.msg ?? JSON.stringify(d)).join(" | ")
          : JSON.stringify(prediction);
    return NextResponse.json({ error: detail }, { status: createRes.status });
  }

  // Poll until done
  let attempts = 0;
  while (
    prediction.status !== "succeeded" &&
    prediction.status !== "failed"    &&
    prediction.status !== "canceled"  &&
    attempts < 60
  ) {
    await sleep(2000);
    attempts++;

    const pollRes = await fetch(
      `https://api.replicate.com/v1/predictions/${prediction.id}`,
      { headers: { Authorization: `Bearer ${REPLICATE_API_KEY}` } }
    );
    prediction = await pollRes.json();

    if (!pollRes.ok) {
      return NextResponse.json(
        { error: prediction.detail ?? JSON.stringify(prediction) },
        { status: pollRes.status }
      );
    }
  }

  if (prediction.status === "failed" || prediction.status === "canceled") {
    return NextResponse.json(
      { error: prediction.error ?? `Prediction ${prediction.status}` },
      { status: 500 }
    );
  }

  if (prediction.status !== "succeeded") {
    return NextResponse.json(
      { error: "Timeout — la génération a pris trop longtemps." },
      { status: 504 }
    );
  }

  const outputUrl = Array.isArray(prediction.output)
    ? prediction.output[0]
    : prediction.output;

  if (!outputUrl) {
    return NextResponse.json(
      { error: "Aucune image retournée par le modèle." },
      { status: 500 }
    );
  }

  return NextResponse.json({ url: outputUrl });
}
