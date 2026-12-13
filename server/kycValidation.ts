export type KycDocumentReference = { fileId?: unknown; [key: string]: unknown };

export function validateKycDocumentReferences(value: unknown): { documents: KycDocumentReference[]; fileIds: string[]; error: string | null } {
  if (!Array.isArray(value) || value.length === 0) {
    return { documents: [], fileIds: [], error: 'Attach at least one securely uploaded identity document before submitting KYC.' };
  }
  const documents = value as KycDocumentReference[];
  const fileIds = documents.map((item) => String(item?.fileId || ''));
  if (fileIds.some((id) => !id)) {
    return { documents, fileIds, error: 'Every KYC document must reference a securely uploaded file.' };
  }
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (fileIds.some((id) => !uuid.test(id)) || new Set(fileIds).size !== fileIds.length) {
    return { documents, fileIds, error: 'KYC documents contain an invalid or duplicate file reference.' };
  }
  return { documents, fileIds, error: null };
}
