import { describe, expect, it } from 'vitest';
import { ATTACHMENT_LIMIT_BYTES, sniffAttachment } from './supportControlPlane';

describe('support attachment validation', () => {
  it('recognizes screenshots and common audio containers from their bytes', () => {
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]);
    expect(sniffAttachment(png, 'image/png', 'screen.png')).toMatchObject({ contentType: 'image/png', kind: 'image' });
    expect(sniffAttachment(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg', 'screen.jpg')).toMatchObject({ kind: 'image' });

    const wave = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WAVE')]);
    expect(sniffAttachment(wave, 'audio/wav', 'voice.wav')).toMatchObject({ contentType: 'audio/wav', kind: 'audio' });
    expect(sniffAttachment(Buffer.from([0x49, 0x44, 0x33, 4, 0, 0]), 'audio/mpeg', 'voice.mp3')).toMatchObject({ contentType: 'audio/mpeg', kind: 'audio' });
  });

  it('accepts documents and plain-text attachments without serving HTML', () => {
    expect(sniffAttachment(Buffer.from('%PDF-1.4\n'), 'application/pdf', 'receipt.pdf')).toMatchObject({ contentType: 'application/pdf', kind: 'file' });
    expect(sniffAttachment(Buffer.from('PK\x03\x04rest'), 'application/zip', 'archive.zip')).toMatchObject({ contentType: 'application/zip', kind: 'file' });
    expect(sniffAttachment(Buffer.from('Support notes\n'), 'text/plain', 'notes.txt')).toMatchObject({ contentType: 'text/plain', kind: 'file' });
    expect(sniffAttachment(Buffer.from('symbol,price\nBTC,1\n'), 'text/csv', 'rates.csv')).toMatchObject({ contentType: 'text/csv', kind: 'file' });
    expect(sniffAttachment(Buffer.from('<html><script>alert(1)</script></html>'), 'text/plain', 'notes.txt')).toBeNull();
  });

  it('rejects a renamed payload instead of trusting its filename or MIME type', () => {
    expect(sniffAttachment(Buffer.from('<script>alert(1)</script>'), 'image/png', 'fake.png')).toBeNull();
    expect(sniffAttachment(Buffer.from([0, 1, 2, 3, 4]), 'application/octet-stream', 'unknown.bin')).toBeNull();
  });

  it('uses one explicit five-megabyte ceiling', () => {
    expect(ATTACHMENT_LIMIT_BYTES).toBe(5 * 1024 * 1024);
  });
});
