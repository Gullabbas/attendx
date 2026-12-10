-- ============================================================================
-- AttendX: Migration 005 - Add manager and supervisor to user_role enum
-- Run this script BEFORE 006_roles_policies.sql (Postgres requires enum
-- additions to commit before referencing the new values).
-- ============================================================================

ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'manager';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'supervisor';
