import * as THREE from 'three';

// Màu áo nhân vật: tô lại riêng vùng áo hoodie (màu xanh bạc hà trên texture gốc), giữ nguyên
// da, tóc, quần, giày. Thêm màu mới = thêm một dòng ở bảng dưới.

export interface Outfit {
    key: string;
    // Màu ô chọn trong sảnh.
    swatch: string;
    hue: number | null;
    saturation: number;
    lightness: number;
}

export const DEFAULT_OUTFIT = 'mint';

export const OUTFITS: Outfit[] = [
    { key: 'mint', swatch: '#8fd9c4', hue: null, saturation: 1, lightness: 1 },
    { key: 'pink', swatch: '#f4a7c3', hue: 335, saturation: 1.1, lightness: 1 },
    { key: 'lavender', swatch: '#b9a7f0', hue: 262, saturation: 1, lightness: 1 },
    { key: 'sky', swatch: '#8cc2f2', hue: 210, saturation: 1.1, lightness: 1 },
    { key: 'lemon', swatch: '#f2dc7a', hue: 50, saturation: 1.3, lightness: 1.02 },
    { key: 'peach', swatch: '#f5b08a', hue: 22, saturation: 1.2, lightness: 1 },
    { key: 'cherry', swatch: '#e35d6a', hue: 355, saturation: 1.6, lightness: 0.82 },
    { key: 'charcoal', swatch: '#4a4f5a', hue: 220, saturation: 0.25, lightness: 0.45 },
];

export const outfitOf = (key: string | null | undefined): Outfit => OUTFITS.find(outfit => outfit.key === key) ?? OUTFITS[0];

// Vùng màu của áo trên texture gốc (độ HSL): xanh bạc hà, đủ đậm để không trúng da hay mảng trắng.
const SOURCE_HUE_MIN = 135;
const SOURCE_HUE_MAX = 195;
const SOURCE_SATURATION_MIN = 0.12;

function rgbToHsl(red: number, green: number, blue: number): [number, number, number] {
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const lightness = (max + min) / 2;
    if (max === min) return [0, 0, lightness];
    const delta = max - min;
    const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    let hue: number;
    if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    return [hue * 60, saturation, lightness];
}

// Texture lưu theo sRGB nên đổi màu trực tiếp trên giá trị sRGB, không qua không gian màu làm việc của three.
function hslToRgb(hue: number, saturation: number, lightness: number): [number, number, number] {
    const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const segment = hue / 60;
    const secondary = chroma * (1 - Math.abs((segment % 2) - 1));
    const [red, green, blue] =
        segment < 1 ? [chroma, secondary, 0] : segment < 2 ? [secondary, chroma, 0] : segment < 3 ? [0, chroma, secondary] : segment < 4 ? [0, secondary, chroma] : segment < 5 ? [secondary, 0, chroma] : [chroma, 0, secondary];
    const offset = lightness - chroma / 2;
    return [red + offset, green + offset, blue + offset];
}

// Tô lại texture áo theo màu chọn; trả texture mới, texture gốc giữ nguyên cho người khác.
export function recolorTexture(source: THREE.Texture, outfit: Outfit): THREE.Texture {
    const image = source.image as CanvasImageSource & { width: number; height: number };
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return source;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;

    for (let index = 0; index < data.length; index += 4) {
        const [hue, saturation, lightness] = rgbToHsl(data[index] / 255, data[index + 1] / 255, data[index + 2] / 255);
        if (hue < SOURCE_HUE_MIN || hue > SOURCE_HUE_MAX || saturation < SOURCE_SATURATION_MIN) continue;
        const [red, green, blue] = hslToRgb((outfit.hue ?? hue) % 360, Math.min(1, saturation * outfit.saturation), Math.min(1, lightness * outfit.lightness));
        data[index] = Math.round(red * 255);
        data[index + 1] = Math.round(green * 255);
        data[index + 2] = Math.round(blue * 255);
    }
    context.putImageData(pixels, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = source.flipY;
    texture.colorSpace = source.colorSpace;
    texture.wrapS = source.wrapS;
    texture.wrapT = source.wrapT;
    return texture;
}
