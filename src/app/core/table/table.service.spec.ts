import { tableLink, tokenFromHash } from './table.service';

describe('Tisch-Link', () => {
  const token = 'a'.repeat(64);

  it('legt den Token ins Fragment und liest ihn wieder aus', () => {
    const link = tableLink(token, 'https://worldweaver.example/app/');
    expect(link).toBe(`https://worldweaver.example/app/tisch#${token}`);
    expect(tokenFromHash(new URL(link).hash)).toBe(token);
  });

  it('lehnt ungültige Fragmente ab', () => {
    expect(tokenFromHash('')).toBeNull();
    expect(tokenFromHash('#abc')).toBeNull();
    expect(tokenFromHash(`#${'G'.repeat(64)}`)).toBeNull();
  });
});
