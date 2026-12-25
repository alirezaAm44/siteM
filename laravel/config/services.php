<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'payment' => [
        'driver' => env('PAYMENT_GATEWAY_DRIVER', 'null'), // null|hmac
        'secret' => env('PAYMENT_GATEWAY_SECRET', ''),
        'merchant_id' => env('PAYMENT_GATEWAY_MERCHANT_ID', ''),
        'base_url' => env('PAYMENT_GATEWAY_BASE_URL', ''),
    ],

    'ai_translation' => [
        // null|openai|google|azure|libretranslate
        'driver' => env('AI_TRANSLATION_DRIVER', 'null'),
        'api_key' => env('AI_TRANSLATION_API_KEY', ''),
        'base_url' => env('AI_TRANSLATION_BASE_URL', 'https://api.openai.com/v1'),
        'model' => env('AI_TRANSLATION_MODEL', 'gpt-4o-mini'),
        // Google Cloud Translation (Basic/v2): first 500k chars/month free,
        // billing account must be enabled even for the free allowance.
        'google_api_key' => env('AI_TRANSLATION_GOOGLE_API_KEY', ''),
        // Azure AI Translator: free F0 resource = 2M chars/month, no expiry.
        'azure_api_key' => env('AI_TRANSLATION_AZURE_API_KEY', ''),
        'azure_region' => env('AI_TRANSLATION_AZURE_REGION', ''),
        // Self-hosted LibreTranslate on your own server (cannot run on
        // PHP shared hosting; point this at your server's URL + API key).
        'libre_base_url' => env('AI_TRANSLATION_LIBRE_BASE_URL', 'http://127.0.0.1:5000'),
        'libre_api_key' => env('AI_TRANSLATION_LIBRE_API_KEY', ''),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
