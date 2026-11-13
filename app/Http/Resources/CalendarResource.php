<?php

namespace App\Http\Resources;

use App\Models\Calendar;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Calendar */
class CalendarResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'calendar_account_id' => $this->calendar_account_id,
            'name' => $this->name,
            'timezone' => $this->timezone,
            'color' => $this->color,
            'access_role' => $this->access_role,
            'writable' => $this->writable(),
            'is_primary' => $this->is_primary,
            'is_visible' => $this->is_visible,
        ];
    }
}
