import { generateReadablePassword, READABLE_PASSWORD_ALPHABET } from "@/lib/readablePassword";
import { randomFillSync } from "crypto";

const nodeRandom = (b: Uint8Array) => { randomFillSync(b); return b; };

describe("generateReadablePassword", () => {
    it("字符表不含易混字符 0 O o 1 l I", () => {
        expect(READABLE_PASSWORD_ALPHABET).not.toMatch(/[0Oo1lI]/);
        expect(new Set(READABLE_PASSWORD_ALPHABET).size).toBe(READABLE_PASSWORD_ALPHABET.length);
    });

    it("长度正确、只用字符表里的字符、分布大致均匀", () => {
        const counts: Record<string, number> = {};
        for (let i = 0; i < 2000; i++) {
            const pw = generateReadablePassword(8, nodeRandom);
            expect(pw).toHaveLength(8);
            expect(pw).not.toMatch(/[0Oo1lI]/);
            for (const ch of pw) {
                expect(READABLE_PASSWORD_ALPHABET).toContain(ch);
                counts[ch] = (counts[ch] || 0) + 1;
            }
        }
        const expected = 16000 / READABLE_PASSWORD_ALPHABET.length;
        expect(Object.keys(counts)).toHaveLength(READABLE_PASSWORD_ALPHABET.length);
        Object.values(counts).forEach(c => {
            expect(c).toBeGreaterThan(expected * 0.6);
            expect(c).toBeLessThan(expected * 1.4);
        });
    });

    it("超出字符表倍数的随机字节会被丢弃，不产生偏差", () => {
        // 56 个字符：224..255 应被丢弃
        const seq = [255, 230, 224, 0, 57];
        let k = 0;
        const fake = (b: Uint8Array) => { for (let i = 0; i < b.length; i++) b[i] = seq[k++ % seq.length]; return b; };
        expect(generateReadablePassword(2, fake)).toBe(READABLE_PASSWORD_ALPHABET[0] + READABLE_PASSWORD_ALPHABET[1]);
    });

    it("长度非正数返回空串", () => {
        expect(generateReadablePassword(0, nodeRandom)).toBe("");
        expect(generateReadablePassword(-1, nodeRandom)).toBe("");
    });
});
