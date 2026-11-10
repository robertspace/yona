// Avvvatars chọn hình (60) và màu (20) từ cùng một giá trị băm của chuỗi `value`, không cho chọn trực tiếp,
// và hai thứ đi cặp cố định. Script này dò, cho từng hình, một chuỗi `value` ra đúng hình đó, và lấy bảng màu
// của thư viện, rồi ghi ra resources/js/shared/avatar/avatarLookTable.ts để giao diện cho chọn hình và màu độc lập.
// Chạy lại khi nâng phiên bản avvvatars-react:  node scripts/generate-avatar-look-table.mjs
import { copyFileSync, appendFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SHAPE_COUNT = 60;

const packageDir = dirname(createRequire(import.meta.url).resolve('avvvatars-react/package.json'));
const probe = join(packageDir, 'dist/probe.esm.mjs');

copyFileSync(join(packageDir, 'dist/avvvatars-react.esm.js'), probe);
appendFileSync(probe, '\nexport { randomNumber, BACKGROUND_COLORS, TEXT_COLORS, SHAPE_COLORS };\n');

try {
    const { randomNumber, BACKGROUND_COLORS, TEXT_COLORS, SHAPE_COLORS } = await import(pathToFileURL(probe).href);
    const valueByShape = Array(SHAPE_COUNT).fill(null);
    let remaining = SHAPE_COUNT;

    for (let attempt = 0; remaining > 0; attempt += 1) {
        const value = attempt.toString(36);
        const shape = randomNumber({ value, min: 1, max: SHAPE_COUNT }) - 1;
        if (valueByShape[shape] === null) {
            valueByShape[shape] = value;
            remaining -= 1;
        }
    }

    const list = items => `[${items.map(item => `'${item}'`).join(', ')}]`;
    writeFileSync(
        new URL('../resources/js/shared/avatar/avatarLookTable.ts', import.meta.url),
        `// Sinh bởi scripts/generate-avatar-look-table.mjs — KHÔNG SỬA TAY.
// Chuỗi \`value\` cho avvvatars ra đúng hình thứ n (1..60), và bảng màu của thư viện.
export const AVATAR_VALUE_BY_SHAPE: readonly string[] = ${list(valueByShape)};

export const AVATAR_BACKGROUND_COLORS: readonly string[] = ${list(BACKGROUND_COLORS)};

export const AVATAR_TEXT_COLORS: readonly string[] = ${list(TEXT_COLORS)};

export const AVATAR_SHAPE_COLORS: readonly string[] = ${list(SHAPE_COLORS)};
`,
    );
} finally {
    rmSync(probe, { force: true });
}
