import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { documentService } from "@/services/document.service";
import { DEFAULT_TOP_K, QUERY_KEYS } from "@/constants/app.constants";
import type { AskDocumentRequest } from "@/types/document.types";

export function useUploadPDFFile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: File) => documentService.uploadPDFFile(payload),
    onSuccess: () => {
      // The new document should appear in the library immediately.
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.documents.all });
    },
  });
}

export function useDocumentsList() {
  return useQuery({
    queryKey: QUERY_KEYS.documents.list(),
    queryFn: () => documentService.getDocumentsList(),
  });
}

export function useDocument(id: number | string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.documents.detail(id ?? ""),
    queryFn: () => documentService.getDocument(id!),
    enabled: id !== undefined && id !== "",
    retry: false,
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number | string) => documentService.deleteDocument(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: QUERY_KEYS.documents.detail(id) });
      return queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.documents.list(),
      });
    },
  });
}

export function useAskDocument(id: number | string) {
  return useMutation({
    mutationFn: (payload: Omit<AskDocumentRequest, "top_k"> & { top_k?: number }) =>
      documentService.askDocument(id, {
        top_k: DEFAULT_TOP_K,
        ...payload,
      }),
  });
}
