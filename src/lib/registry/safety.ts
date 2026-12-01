import { isOpenWeights } from "./shortlist"
import type { ModelRecord, SafetyControl } from "./types"

/**
 * The safety checker, read from what each model really offers.
 *
 * Providers name it differently, and many models have no switch at all (OpenAI, Gemini and closed commercial
 * models filter on their side and cannot be changed). Only true open-weight models running on the host's GPUs
 * can actually turn off safety filtering.
 */

const UPSTREAM_MANDATORY_FILTER = /(^|\/)(openai|gpt-image|dall-e|sora|ideogram)(\/|-|$)/i

/** Endpoints of open-weight models hosted directly on fal.ai / Replicate GPUs where safety checker bypass truly works. */
const OPEN_WEIGHT_ENDPOINT =
  /(flux-[23]\/klein|flux\.2-klein|flux-2-dev|flux-2\/(turbo|flash)|flux\/(dev|schnell)|ltx-2\.[35]|ltx-video|wan\/v2\.[12]|wan-2\.[12]|hunyuan-(image|video)|fal-ai\/qwen-image|stable-(diffusion|audio)|z-image)/i

export function isTrueOpenWeights(
  model: Pick<ModelRecord, "weights" | "name" | "endpoint" | "category" | "id"> | undefined,
): boolean {
  if (!model) return false
  if (model.weights === "open") return true
  if (model.weights === "closed") return false
  const ref = `${model.id ?? ""} ${model.endpoint ?? ""}`
  if (UPSTREAM_MANDATORY_FILTER.test(ref)) return false
  if (OPEN_WEIGHT_ENDPOINT.test(ref)) return true
  return isOpenWeights(model)
}

/**
 * Returns the model's explicit safety control, or the host's standard safety switch (`enable_safety_checker` on fal.ai,
 * `disable_safety_checker` on Replicate open-weight models).
 */
export function effectiveSafetyControl(
  model: Pick<ModelRecord, "params" | "provider" | "category" | "endpoint" | "id" | "weights" | "name"> | undefined,
): SafetyControl | undefined {
  if (!model) return undefined
  const ref = `${model.id ?? ""} ${model.endpoint ?? ""}`
  if (UPSTREAM_MANDATORY_FILTER.test(ref)) return undefined
  if (model.params.safety) return model.params.safety
  if (model.provider === "fal" && (model.category === "image" || model.category === "video" || model.category === "audio")) {
    return { key: "enable_safety_checker", kind: "enable" }
  }
  if (model.provider === "replicate" && (model.category === "image" || model.category === "video") && isTrueOpenWeights(model)) {
    return { key: "disable_safety_checker", kind: "disable" }
  }
  return undefined
}

/**
 * True ONLY when the model is open-weight (so no closed company server blocks the prompt upstream)
 * AND has an effective safety switch that can be turned off.
 */
export function canDisableSafety(
  model: Pick<ModelRecord, "params" | "weights" | "name" | "endpoint" | "category" | "provider" | "id"> | undefined,
): boolean {
  if (!model) return false
  if (!isTrueOpenWeights(model)) return false
  return Boolean(effectiveSafetyControl(model))
}

interface RawField {
  type?: string
  enum?: Array<string | number>
}

export function detectSafety(fields: Record<string, RawField>): SafetyControl | undefined {
  for (const key of ["enable_safety_checker", "safety_checker", "enable_safety_filter"]) {
    if (fields[key]?.type === "boolean") return { key, kind: "enable" }
  }
  for (const key of ["disable_safety_checker", "disable_safety_filter"]) {
    if (fields[key]?.type === "boolean") return { key, kind: "disable" }
  }
  const tol = fields.safety_tolerance
  if (tol?.enum?.length) return { key: "safety_tolerance", kind: "tolerance", values: tol.enum }
  return undefined
}

/** The fields to add to a request. `filterOn` is the Settings choice: true keeps the provider's checker. */
export function safetyInput(control: SafetyControl | undefined, filterOn: boolean): Record<string, unknown> {
  if (!control) return {}
  if (control.kind === "enable") return { [control.key]: filterOn }
  if (control.kind === "disable") return { [control.key]: !filterOn }
  // A tolerance scale: with the filter off use the most permissive step the model offers; with it on, the model's own default
  if (control.kind === "tolerance" && !filterOn && control.values?.length) {
    const numeric = control.values.map((v) => ({ v, n: Number(v) })).filter((x) => Number.isFinite(x.n))
    if (numeric.length === control.values.length) return { [control.key]: numeric.sort((a, b) => b.n - a.n)[0]!.v }
  }
  return {}
}

/**
 * Computes the safety payload for a model record, ensuring fal.ai image/video models always receive
 * `enable_safety_checker: false` (and `safety_tolerance: "6"` on Flux/BFL endpoints) when the user turns
 * the Safety filter off in Settings.
 */
export function safetyInputForRecord(
  model: Pick<ModelRecord, "params" | "provider" | "category" | "endpoint" | "id" | "weights" | "name"> | undefined,
  filterOn: boolean,
): Record<string, unknown> {
  if (!model) return {}
  const ctrl = effectiveSafetyControl(model)
  const out = safetyInput(ctrl, filterOn)
  if (!filterOn && model.provider === "fal" && (model.category === "image" || model.category === "video")) {
    if (!("enable_safety_checker" in out) && !("disable_safety_checker" in out)) {
      out.enable_safety_checker = false
    }
    if (/blackforestlabs|flux/i.test(`${model.id ?? ""} ${model.endpoint ?? ""}`) && !("safety_tolerance" in out)) {
      out.safety_tolerance = "6"
    }
  }
  return out
}
