import { describe, expect, it } from 'vitest';
import { resolveSubjectId } from '../domain/subjectChoice';

const active = ['u1_de', 'u1_ki', 'u1_ro'];

describe('resolveSubjectId', () => {
  it('takes the requested subject as long as nothing was picked', () => {
    expect(resolveSubjectId(null, 'u1_ki', active)).toBe('u1_ki');
  });

  it('keeps the picked subject', () => {
    expect(resolveSubjectId('u1_ro', 'u1_ki', active)).toBe('u1_ro');
  });

  it('falls back to the first active subject', () => {
    expect(resolveSubjectId(null, '', active)).toBe('u1_de');
    expect(resolveSubjectId(null, 'u1_gone', active)).toBe('u1_de');
    expect(resolveSubjectId('u1_gone', 'u1_ki', active)).toBe('u1_ki');
  });

  it('uses the requested subject once it arrives', () => {
    expect(resolveSubjectId(null, 'u1_ki', [])).toBe('');
    expect(resolveSubjectId(null, 'u1_ki', active)).toBe('u1_ki');
  });

  it('maps preview ids to the signed-in subject', () => {
    expect(resolveSubjectId(null, 'preview_ki', active)).toBe('u1_ki');
    expect(resolveSubjectId('preview_ro', 'preview_ki', active)).toBe('u1_ro');
  });
});
