// Pakka Sauda: maps action error codes (04-contracts.md section 9) to readable English. Owner: Workstream D.
import { BID_ERROR_TEXT, type BidRuleError } from '@/lib/rules';

export function errorText(code: string): string {
  if (code in BID_ERROR_TEXT) return BID_ERROR_TEXT[code as BidRuleError];
  if (code === 'NOT_IMPLEMENTED') return 'Not built yet.';
  if (code === 'NOT_SIGNED_IN' || code === 'WRONG_ROLE') return 'Please choose a user again.';
  if (code === 'BID_NOT_PENDING') return 'This bid is no longer open.';
  if (code === 'TOKEN_EXPIRED') return 'Token window passed; the listing has reopened.';
  if (code.startsWith('BAD_TRANSITION') || code === 'CONCURRENT_UPDATE') return 'Someone already updated this deal. Refreshing…';
  if (code === 'NOT_YOUR_SAUDA' || code === 'NOT_YOUR_LISTING' || code === 'NOT_YOUR_BID' || code.startsWith('ROLE_NOT_ALLOWED'))
    return 'Not allowed.';
  if (code === 'NOT_A_SHORTFALL') return 'Weight is not below 80% of the low estimate.';
  if (code === 'FILE_TOO_LARGE') return 'Photo is too large (max 5 MB).';
  if (code === 'NOT_AN_IMAGE') return 'That file is not an image.';
  if (code === 'UNKNOWN_CROP') return 'That crop is not in the catalogue.';
  if (code === 'CROP_EXISTS') return 'A crop with this id already exists.';
  if (code.startsWith('KEYWORD_IN_USE:')) return `“${code.slice(15)}” already names another crop. Use a different word.`;
  if (code === 'NO_PROFILE_TO_COPY') return 'That crop has no grading profile to copy.';
  if (code === 'ATTRIBUTE_EXISTS') return 'An attribute with this key already exists.';
  if (code.includes('PROFILE_VERSION_IS_IMMUTABLE')) return 'Published versions cannot change. Publish a new version instead.';
  if (code.includes('PROFILE_NEEDS_CRITERIA')) return 'Add at least one quality attribute.';
  if (code.startsWith('BAD_CRITERIA:') || code.startsWith('BAD_QUALITY_VALUE:')) {
    const [, key, problem] = code.split(':');
    const why: Record<string, string> = {
      LIMITS_OUT_OF_ORDER: 'grade A must be at least as strict as B, and B as C',
      NO_LIMITS: 'set a limit for at least one grade',
      UNKNOWN_ATTRIBUTE: 'unknown attribute',
      DUPLICATE_ATTRIBUTE: 'listed twice',
      NOT_AN_OPTION: 'not one of its options',
      NOT_A_NUMBER: 'must be a number',
      BELOW_MIN: 'below the minimum',
      ABOVE_MAX: 'above the maximum',
      NOT_IN_PROFILE: 'not part of this profile',
    };
    const p = problem?.startsWith('BAD_LIMIT_') ? `grade ${problem.slice(10)} limit is not valid` : (why[problem ?? ''] ?? problem);
    return `${key}: ${p}.`;
  }
  return code.startsWith('DB_ERROR') ? 'Something went wrong. Please try again.' : code;
}
