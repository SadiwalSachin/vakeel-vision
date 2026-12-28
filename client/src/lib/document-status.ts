import type { DocumentStatus } from "@/types/document.types";

/** What the user cares about: can I ask questions yet? */
export type DocumentUiStatus = "ready" | "processing" | "failed";

/**
 * Map backend status → UI status.
 * The server sets "processed" once a document is chunked and embedded.
 */
export function getDocumentUiStatus(status: DocumentStatus): DocumentUiStatus {
  switch (status) {
    case "processed":
    case "analyzed":
      return "ready";
    case "failed":
      return "failed";
    default:
      return "processing";
  }
}

export function isDocumentReady(status: DocumentStatus): boolean {
  return getDocumentUiStatus(status) === "ready";
}
