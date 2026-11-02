<?php

namespace App\Services\Integrations\YonaAgent;

use RuntimeException;

/** Không tới được Yona Agent lúc này (máy tắt, tunnel đứt, đang khởi động lại): đáng thử lại sau. */
class AgentUnavailable extends RuntimeException {}
