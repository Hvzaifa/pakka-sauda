// Pakka Sauda: tests for lib/voice/understand.ts (crop and quality values from the farmer's own words).
// The words come from the catalogue and the attribute library (fixtures mirror the database seed).
import { describe, expect, it } from 'vitest';
import { crops, gradings } from '../fixtures';
import { evaluate } from '../grading';
import { matchCrop, readQualityValues } from './understand';

describe('matchCrop', () => {
  it.each([
    ['آلو', 'potato'],
    ['میں آلو بیچنا چاہتا ہوں', 'potato'],
    ['aloo bechne hain', 'potato'],
    ['گندم', 'wheat'],
    ['ہمیں کنک بیچنی ہے', 'wheat'],
    ['pyaz', 'onion'],
    ['چاول۔', 'rice'],
    ['کپاس کی پھٹی', 'cotton'],
    ['گنا', 'sugarcane'],
    ['آم بیچنے ہیں', 'mango'],
    ['Tomatoes', 'tomato'],
    ['گندم اور آلو', 'wheat'], // first crop named wins
    ['جی ہاں', null],
    ['آمدنی اچھی ہے', null], // آم must not match inside آمدنی
    ['گناہ', null], // گنا must not match inside گناہ
  ])('%s -> %s', (t, want) => expect(matchCrop(t, crops)).toBe(want));

  it('finds a crop an admin added, with no code change', () => {
    const banana = { id: 'banana', keywords: ['کیلا', 'کیلے', 'kela'] };
    expect(matchCrop('کیلے بیچنے ہیں', [...crops, banana])).toBe('banana');
    expect(matchCrop('کیلے بیچنے ہیں', crops)).toBeNull();
  });
});

describe('readQualityValues + evaluate', () => {
  const grade = (crop: string, t: string) => {
    const g = gradings[crop];
    return evaluate(g, readQualityValues(t, g.attributes), 'farmer').grade;
  };
  it.each([
    ['potato', 'آلو بڑے ہیں، سخت ہیں اور کوئی داغ نہیں', 'A'],
    ['potato', 'بڑے اور صاف آلو', 'A'],
    ['potato', 'bare aur saaf hain', 'A'],
    ['potato', 'درمیانے ہیں', 'B'],
    ['potato', 'بڑے ہیں لیکن تھوڑے داغ ہیں', 'B'],
    ['potato', 'کچھ داغ ہیں', 'B'],
    ['potato', 'کوئی داغ ہے', 'B'],
    ['potato', 'چھوٹے آلو ہیں', 'C'],
    ['potato', 'بڑے ہیں مگر زیادہ داغ ہیں', 'C'],
    ['potato', 'کچھ آلو کٹے ہوئے ہیں', 'C'],
    ['potato', 'نرم ہو گئے ہیں', 'C'],
    ['wheat', 'دانہ بڑا اور سوکھا ہے', 'A'],
    ['wheat', 'گندم میں نمی ہے', 'C'],
    ['wheat', 'گیلی ہے', 'C'],
  ])('%s: %s -> %s', (crop, t, want) => expect(grade(crop, t)).toBe(want));

  it('returns no suggestion when nothing is understood', () => {
    expect(grade('potato', 'پتہ نہیں')).toBeNull();
  });

  it('reports what it heard; the longest keyword wins', () => {
    expect(readQualityValues('بڑے سخت آلو، کوئی داغ نہیں', gradings.potato.attributes)).toEqual({ size: 'large', firmness: 'firm', marks: 'none' });
    expect(readQualityValues('کیڑا نہیں ہے', gradings.potato.attributes)).toEqual({ decay: 'none' });
  });

  it('only listens for the attributes of the crop’s own profile', () => {
    expect(readQualityValues('سوکھا ہے', gradings.potato.attributes)).toEqual({});
    expect(readQualityValues('سوکھا ہے', gradings.wheat.attributes)).toEqual({ dryness: 'dry' });
  });
});
