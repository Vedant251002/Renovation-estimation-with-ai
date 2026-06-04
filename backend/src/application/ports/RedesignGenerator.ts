// Port: generates a redesigned image by editing a masked region of a photo.
// Application owns this abstraction; infrastructure (Vertex) implements it.

export interface RedesignInput {
  /** Base64-encoded source photo of the house exterior. */
  readonly baseImageBase64: string;
  /** Base64-encoded black/white mask marking the region to repaint. */
  readonly maskImageBase64: string;
  /** Text prompt describing the material/finish to apply in the mask. */
  readonly prompt: string;
  /** How many candidate images to return (1-4). */
  readonly sampleCount?: number;
}

export interface GeneratedImage {
  readonly bytesBase64: string;
  readonly mimeType: string;
}

export interface RedesignGenerator {
  generate(input: RedesignInput): Promise<readonly GeneratedImage[]>;
}
