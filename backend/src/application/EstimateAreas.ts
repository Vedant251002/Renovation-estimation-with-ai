// Use case: estimate real-world surface areas from region boxes (req 5.5).
// Pure domain computation; no external dependencies.
import { estimateAreas, type AreaEstimate, type AreaEstimateInput } from "../domain/areaEstimator.js";

export class EstimateAreas {
  execute(input: AreaEstimateInput): AreaEstimate {
    return estimateAreas(input);
  }
}
