// 比赛进入密码等需要手抄手输的密码：去掉容易看错的 0 O o 1 l I。
// 与后端 PasswordManager.READABLE_PASSWORD_ALPHABET 保持一致。
export const READABLE_PASSWORD_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";

type RandomSource = (bytes: Uint8Array) => Uint8Array;

const defaultRandom: RandomSource = (bytes) => window.crypto.getRandomValues(bytes);

/** 用浏览器安全随机数生成，按字符表均匀取样（拒绝采样，无偏差）。 */
export function generateReadablePassword (length = 8, random: RandomSource = defaultRandom,
    alphabet: string = READABLE_PASSWORD_ALPHABET): string {
    if (!(length > 0)) {
        return "";
    }
    const n = alphabet.length;
    const limit = 256 - (256 % n);
    let rs = "";
    while (rs.length < length) {
        const bytes = random(new Uint8Array(Math.max(16, (length - rs.length) * 2)));
        for (let i = 0; i < bytes.length && rs.length < length; i++) {
            if (bytes[i] < limit) {
                rs += alphabet[bytes[i] % n];
            }
        }
    }
    return rs;
}
