<?php

namespace App\Http\Controllers\SuperAdmin;

use App\Support\SuperAdmin\Dashboard;
use App\Support\SuperAdmin\Dashboards\AgentBotDashboard;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class AgentBotsController extends ResourceController
{
    protected function dashboard(): Dashboard
    {
        return app(AgentBotDashboard::class);
    }

    protected function assign(Model $record, Request $request): void
    {
        $payload = (array) $request->input('agent_bot', []);

        foreach (['name', 'description', 'outgoing_url'] as $attribute) {
            if (array_key_exists($attribute, $payload)) {
                $record->{$attribute} = $payload[$attribute];
            }
        }
        if (array_key_exists('account', $payload)) {
            $record->account_id = filled($payload['account']) ? (int) $payload['account'] : null;
        }
    }

    public function destroyAvatar(int $id): RedirectResponse
    {
        $this->findRecord($id)->removeAvatar();

        return back();
    }
}
