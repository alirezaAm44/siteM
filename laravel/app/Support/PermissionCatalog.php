<?php
namespace App\Support;

/**
 * Resource/action catalogue mirroring docs/PERMISSIONS.md of the original
 * build. A grant covers exactly one (resource, action) pair, optionally
 * scoped to global | category | series | campaign.
 */
class PermissionCatalog
{
    /** resource => [actions...] */
    public const CATALOG = [
        'campaigns' => ['create', 'read', 'update', 'delete', 'publish'],
        'campaign_categories' => ['create', 'read', 'update', 'delete', 'reorder'],
        'campaign_series' => ['create', 'read', 'update', 'delete'],
        'donations' => ['create', 'read', 'update', 'export', 'read_sensitive'],
        'expenses' => ['create', 'read', 'update', 'approve', 'export'],
        'financial_documents' => ['create', 'read', 'delete'],
        'financial_reports' => ['create', 'read', 'approve', 'publish', 'export'],
        'news' => ['create', 'read', 'update', 'delete', 'publish'],
        'pages' => ['create', 'read', 'update', 'delete', 'publish'],
        'public_reports' => ['create', 'read', 'update', 'approve', 'publish'],
        'media' => ['create', 'read', 'delete'],
        'users' => ['create', 'read', 'update', 'delete', 'manage_permissions'],
        'translations' => ['update', 'force_overwrite_manual'],
        'settings' => ['read', 'update'],
        'audit_logs' => ['read', 'export'],
    ];

    /** Scopable resources (grant may carry category/series/campaign scope). */
    public const SCOPED_RESOURCES = [
        'campaigns', 'donations', 'expenses', 'financial_documents',
        'financial_reports', 'public_reports', 'audit_logs',
    ];

    /** Convenience presets for the admin UI (write ordinary grant rows). */
    public const PRESETS = [
        'campaign_manager' => [
            'campaigns:create', 'campaigns:read', 'campaigns:update', 'campaigns:publish',
            'media:create', 'media:read', 'media:delete', 'translations:update',
        ],
        'finance_viewer' => [
            'donations:read', 'expenses:read', 'financial_reports:read',
            'financial_documents:read', 'audit_logs:read',
        ],
        'finance_officer' => [
            'donations:read', 'donations:create', 'donations:export',
            'expenses:create', 'expenses:read', 'expenses:update', 'expenses:approve', 'expenses:export',
            'financial_documents:create', 'financial_documents:read', 'financial_documents:delete',
            'financial_reports:create', 'financial_reports:read', 'financial_reports:approve',
            'public_reports:create', 'public_reports:read', 'public_reports:update',
            'public_reports:approve', 'public_reports:publish',
            'audit_logs:read', 'audit_logs:export', 'media:create', 'media:read',
        ],
        'content_editor' => [
            'news:create', 'news:read', 'news:update', 'news:delete', 'news:publish',
            'pages:create', 'pages:read', 'pages:update', 'pages:delete', 'pages:publish',
            'media:create', 'media:read', 'media:delete', 'translations:update',
            'settings:read',
        ],
    ];

    public static function resources(): array
    {
        return array_keys(self::CATALOG);
    }

    public static function actions(string $resource): array
    {
        return self::CATALOG[$resource] ?? [];
    }

    public static function isScoped(string $resource): bool
    {
        return in_array($resource, self::SCOPED_RESOURCES, true);
    }

    public static function isValid(string $resource, string $action): bool
    {
        return in_array($action, self::actions($resource), true);
    }
}
