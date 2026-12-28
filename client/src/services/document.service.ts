import { apiClient } from "@/lib/axios";
import { API_ROUTES } from "@/lib/api-routes";
import type {
  AskDocumentRequest,
  AskDocumentResponse,
  Document,
} from "@/types/document.types";

export const documentService = {
  uploadPDFFile: async (payload: File): Promise<Document> => {
    const formData = new FormData();
    formData.append("file", payload);

    const { data } = await apiClient.post<Document>(
      API_ROUTES.documents.upload,
      formData
    );

    return data;
  },

  getDocumentsList: async (): Promise<Document[]> => {
    const { data } = await apiClient.get<Document[]>(
      API_ROUTES.documents.list
    );
    return data;
  },

  getDocument: async (id: number | string): Promise<Document> => {
    const { data } = await apiClient.get<Document>(
      API_ROUTES.documents.getById(id)
    );
    return data;
  },

  deleteDocument: async (id: number | string): Promise<void> => {
    await apiClient.delete(API_ROUTES.documents.delete(id));
  },

  askDocument: async (
    id: number | string,
    payload: AskDocumentRequest
  ): Promise<AskDocumentResponse> => {
    const { data } = await apiClient.post<AskDocumentResponse>(
      API_ROUTES.documents.ask(id),
      payload
    );
    return data;
  },
};
