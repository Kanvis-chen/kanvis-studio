// Kanvis Video Copyright (c) 2026 Kanvis Chen MIT License - https://opensource.org/licenses/MIT
import { MOTION_CATALOG, planCaptionMotions, type SemanticCaption, type SemanticMotionSuggestion } from "@visualhyper/core";
import { z } from "zod";

export type SemanticAIResult = { provider: "model" | "rules"; model?: string; suggestions: SemanticMotionSuggestion[]; warning?: string };

const suggestionSchema = z.object({
  captionId: z.string(),
  componentId: z.string(),
  confidence: z.number().min(0).max(1),
  reason: z.string(),
  props: z.record(z.string(), z.unknown()).default({}),
  alternatives: z.array(z.string()).default([]),
}).strict();

function jsonFromModel(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)?.[1];
  const candidate = fenced ?? text.slice(text.indexOf("["), text.lastIndexOf("]") + 1);
  return JSON.parse(candidate);
}

export async function planCaptionsWithModel(captions: SemanticCaption[], fps: number, density = .65, fetcher: typeof fetch = fetch): Promise<SemanticAIResult> {
  const fallback = () => ({ provider: "rules" as const, suggestions: planCaptionMotions(captions, fps, density) });
  const baseUrl = process.env.KANVIS_AI_BASE_URL?.replace(/\/$/, "");
  const apiKey = process.env.KANVIS_AI_API_KEY;
  const model = process.env.KANVIS_AI_MODEL;
  if (!baseUrl || !apiKey || !model) return { ...fallback(), warning: "未配置 KANVIS_AI_BASE_URL / KANVIS_AI_API_KEY / KANVIS_AI_MODEL，已使用可复现的本地规则引擎。" };

  const allowed = MOTION_CATALOG.map((item) => ({ id: item.id, name: item.name, description: item.description, props: Object.keys(item.propsSchema) }));
  const response = await fetcher(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "你是视频动效导演。只输出 JSON：{\"suggestions\":[{captionId,componentId,confidence,reason,props,alternatives}]}。只允许使用给定组件，不要每句都加动效，优先数据、步骤、对比、定义、金句和悬念。" },
        { role: "user", content: JSON.stringify({ fps, density, components: allowed, captions }) },
      ],
    }),
  });
  if (!response.ok) return { ...fallback(), warning: `模型请求失败 ${response.status}，已回退本地规则引擎。` };
  try {
    const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = jsonFromModel(payload.choices?.[0]?.message?.content ?? "") as { suggestions?: unknown[] } | unknown[];
    const candidates = Array.isArray(parsed) ? parsed : parsed.suggestions ?? [];
    const captionMap = new Map(captions.map((caption) => [caption.id, caption]));
    const allowedIds = new Set(MOTION_CATALOG.map((item) => item.id));
    const suggestions = candidates.map((value) => suggestionSchema.safeParse(value)).filter((value) => value.success).map((value) => value.data).filter((value) => allowedIds.has(value.componentId) && captionMap.has(value.captionId)).map((value) => {
      const caption = captionMap.get(value.captionId)!;
      return { ...value, startFrame: Math.max(0, Math.round(caption.startMs / 1_000 * fps)), durationFrames: Math.max(Math.round(fps * 1.2), Math.round((caption.endMs - caption.startMs) / 1_000 * fps)) };
    });
    return suggestions.length ? { provider: "model", model, suggestions } : { ...fallback(), warning: "模型未返回可验证的编排，已回退本地规则引擎。" };
  } catch {
    return { ...fallback(), warning: "模型返回不是有效的结构化 JSON，已回退本地规则引擎。" };
  }
}
