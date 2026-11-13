<?php

namespace App\Http\Resources;

use App\Models\CalendarAccount;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin CalendarAccount */
class CalendarAccountResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'provider' => $this->provider,
            'email' => $this->email,
            'display_name' => $this->display_name,
            'needs_reauth' => $this->needsReauthorization(),
            'calendars' => CalendarResource::collection($this->whenLoaded('calendars')),
        ];
    }
}
