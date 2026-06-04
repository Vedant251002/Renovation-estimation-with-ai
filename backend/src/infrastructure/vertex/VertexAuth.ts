// Shared Vertex AI auth + endpoint helpers, used by all Vertex clients.
// Resolves credentials and project id via Application Default Credentials,
// so only GOOGLE_APPLICATION_CREDENTIALS (the key file path) is required.
import { GoogleAuth } from "google-auth-library";

const SCOPE = "https://www.googleapis.com/auth/cloud-platform";

export class VertexAuth {
  private readonly auth = new GoogleAuth({ scopes: [SCOPE] });
  private cachedProject?: string;
  private cachedToken?: string;
  private tokenExpiresAt = 0;

  async accessToken(): Promise<string> {
    const now = Date.now();
    // Refresh 5 minutes before expiry (tokens last ~1 hour)
    if (this.cachedToken && now < this.tokenExpiresAt - 5 * 60 * 1000) {
      return this.cachedToken;
    }
    const token = await this.auth.getAccessToken();
    if (!token) throw new Error("Failed to obtain Vertex AI access token");
    this.cachedToken = token;
    this.tokenExpiresAt = now + 60 * 60 * 1000; // 1 hour
    return token;
  }

  /**
   * Project id resolution order:
   * 1. GCP_PROJECT_ID env (explicit override — needed for ADC user creds that
   *    don't carry a project id),
   * 2. the credentials/metadata via GoogleAuth.getProjectId().
   */
  async projectId(): Promise<string> {
    if (this.cachedProject) return this.cachedProject;
    const fromEnv = process.env.GCP_PROJECT_ID;
    this.cachedProject = fromEnv && fromEnv.trim() ? fromEnv : await this.auth.getProjectId();
    return this.cachedProject;
  }
}

/** Builds the publisher-model :predict / :generateContent endpoint URL. */
export function modelEndpoint(
  projectId: string,
  location: string,
  model: string,
  method: "predict" | "generateContent"
): string {
  return (
    `https://${location}-aiplatform.googleapis.com/v1/projects/` +
    `${projectId}/locations/${location}/publishers/google/models/${model}:${method}`
  );
}
