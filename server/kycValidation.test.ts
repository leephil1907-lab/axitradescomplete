import { describe, expect, it } from 'vitest';
import { validateKycDocumentReferences } from './kycValidation';

const first = '123e4567-e89b-42d3-a456-426614174000';
const second = '123e4567-e89b-42d3-a456-426614174001';

describe('validateKycDocumentReferences', () => {
  it('requires at least one uploaded document', () => {
    expect(validateKycDocumentReferences([]).error).toContain('at least one');
    expect(validateKycDocumentReferences(null).error).toContain('at least one');
  });

  it('requires every document to include a file reference', () => {
    expect(validateKycDocumentReferences([{ fileName: 'passport.pdf' }]).error).toContain('Every KYC document');
  });

  it('rejects malformed and duplicate file references', () => {
    expect(validateKycDocumentReferences([{ fileId: 'not-a-uuid' }]).error).toContain('invalid or duplicate');
    expect(validateKycDocumentReferences([{ fileId: first }, { fileId: first }]).error).toContain('invalid or duplicate');
  });

  it('accepts distinct UUID file references', () => {
    const result = validateKycDocumentReferences([{ fileId: first }, { fileId: second }]);
    expect(result.error).toBeNull();
    expect(result.fileIds).toEqual([first, second]);
  });
});
