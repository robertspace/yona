<?php

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/**
 * `messages.content_attributes` như cast `array`, cộng hai việc để không lưu một
 * thân thư nhiều lần:
 * - ghi: trong `email.html_content` / `email.text_content`, `reply` bằng `full` và
 *   `quoted` bằng `reply` thì bỏ, ghi tên khoá nguồn vào `same_as`;
 * - đọc: dựng lại đủ `full`/`reply`/`quoted` từ `same_as`, nên mọi nơi đọc (API,
 *   webhook, giao diện) vẫn thấy hình dạng cũ.
 * Ghi JSON không thoát unicode: chữ tiếng Việt mỗi ký tự 2–3 byte thay vì 6.
 *
 * @implements CastsAttributes<array<string, mixed>|null, array<string, mixed>|null>
 */
class MessageContentAttributes implements CastsAttributes
{
    private const BODY_KEYS = ['html_content', 'text_content'];

    // khoá => khoá nó hay trùng, theo thứ tự dựng lại
    private const DERIVED_FROM = ['reply' => 'full', 'quoted' => 'reply'];

    private const SAME_AS_KEY = 'same_as';

    public function get(Model $model, string $key, mixed $value, array $attributes): ?array
    {
        $decoded = is_string($value) ? json_decode($value, true) : $value;

        return is_array($decoded) ? $this->mapBodies($decoded, $this->expand(...)) : null;
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): array
    {
        if ($value === null) {
            return [$key => null];
        }

        $array = is_array($value) ? $value : (array) json_decode((string) $value, true);

        return [$key => json_encode($this->mapBodies($array, $this->compact(...)), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)];
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  callable(array<string, mixed>): array<string, mixed>  $transform
     * @return array<string, mixed>
     */
    private function mapBodies(array $attributes, callable $transform): array
    {
        if (! is_array($attributes['email'] ?? null)) {
            return $attributes;
        }

        foreach (self::BODY_KEYS as $bodyKey) {
            if (is_array($attributes['email'][$bodyKey] ?? null)) {
                $attributes['email'][$bodyKey] = $transform($attributes['email'][$bodyKey]);
            }
        }

        return $attributes;
    }

    /**
     * @param  array<string, mixed>  $body
     * @return array<string, mixed>
     */
    private function compact(array $body): array
    {
        $body = $this->expand($body);
        $sameAs = [];

        foreach (self::DERIVED_FROM as $derived => $source) {
            if (isset($body[$derived], $body[$source]) && $body[$derived] === $body[$source]) {
                $sameAs[$derived] = $source;
            }
        }

        foreach (array_keys($sameAs) as $derived) {
            unset($body[$derived]);
        }

        return $sameAs === [] ? $body : [...$body, self::SAME_AS_KEY => $sameAs];
    }

    /**
     * @param  array<string, mixed>  $body
     * @return array<string, mixed>
     */
    private function expand(array $body): array
    {
        $sameAs = $body[self::SAME_AS_KEY] ?? null;
        unset($body[self::SAME_AS_KEY]);

        if (! is_array($sameAs)) {
            return $body;
        }

        foreach (self::DERIVED_FROM as $derived => $source) {
            if (($sameAs[$derived] ?? null) === $source && array_key_exists($source, $body)) {
                $body[$derived] = $body[$source];
            }
        }

        return $body;
    }
}
