<?php

namespace App\Services\Integrations\YonaAgent;

use App\Support\TimestampedSignature;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Client ký của API Yona Agent: mỗi request là `POST {api_url}` mang `{ op, params, nonceId }`,
 * ký đúng chuỗi body gửi đi. Webhook agent gửi về cũng ký cùng công thức, kiểm ở `verifies`.
 */
class YonaAgentClient
{
    private const TIMEOUT_SECONDS = 15;

    public function isConfigured(): bool
    {
        return filled($this->apiUrl()) && filled($this->kid()) && filled($this->secret());
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    public function call(string $op, array $params, ?int $timeoutSeconds = null): array
    {
        $body = (string) json_encode(['op' => $op, 'params' => $params, 'nonceId' => Str::random(32)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $timestamp = (string) now()->getTimestamp();

        try {
            $response = Http::withHeaders([
                'x-agent-kid' => $this->kid(),
                'x-agent-timestamp' => $timestamp,
                'x-agent-signature' => TimestampedSignature::sign($this->secret(), $timestamp, $body),
            ])
                ->timeout($timeoutSeconds ?? self::TIMEOUT_SECONDS)
                ->withBody($body, 'application/json')
                ->post($this->apiUrl());
        } catch (ConnectionException $exception) {
            throw new AgentUnavailable("Yona Agent {$op}: {$exception->getMessage()}", previous: $exception);
        }

        // The agent's machine is off or its tunnel is down (5xx from the edge in front of it): worth trying later.
        if ($response->serverError()) {
            throw new AgentUnavailable("Yona Agent {$op}: HTTP {$response->status()}");
        }

        if ($response->json('ok') !== true) {
            throw new AgentRefused("Yona Agent {$op} failed: HTTP {$response->status()} ".(string) $response->json('error'));
        }

        return (array) $response->json('result');
    }

    public function verifies(?string $kid, ?string $timestamp, string $body, ?string $signature): bool
    {
        return $this->isConfigured()
            && hash_equals($this->kid(), (string) $kid)
            && TimestampedSignature::verify($this->secret(), $timestamp, $body, $signature);
    }

    private function apiUrl(): string
    {
        return (string) config('services.yona_agent.api_url');
    }

    private function kid(): string
    {
        return (string) config('services.yona_agent.kid');
    }

    private function secret(): string
    {
        return (string) config('services.yona_agent.secret');
    }
}
