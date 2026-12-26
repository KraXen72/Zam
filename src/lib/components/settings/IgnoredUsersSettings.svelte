<script lang="ts">
    // Soft-ignored users (MSC4584). Rooms and servers can only be added in
    // other clients, but whatever is hidden has to be findable here.
    import { t } from "$lib/i18n";
    import Avatar from "$lib/components/ui/Avatar.svelte";
    import ToggleSwitch from "$lib/components/ui/ToggleSwitch.svelte";
    import SettingRow from "$lib/components/settings/SettingRow.svelte";
    import { getRoom } from "$lib/matrix/client";
    import {
        setSoftIgnoreEnabled,
        setUserIgnored,
        softIgnoreConfig,
        unignoreRoom,
        unignoreServer,
    } from "$lib/stores/softIgnore.svelte";
    import { showErrorToast } from "$lib/stores/toasts.svelte";

    let pending = $state<string | null>(null);
    const config = $derived(softIgnoreConfig());
    const entries = $derived([
        ...[...config.ignoredUsers].sort().map((id) => ({
            id,
            label: id,
            remove: () => setUserIgnored(id, false),
        })),
        ...[...config.ignoredServers].sort().map((id) => ({
            id,
            label: id,
            remove: () => unignoreServer(id),
        })),
        ...[...config.ignoredRooms].sort().map((id) => ({
            id,
            label: getRoom(id)?.name ?? id,
            remove: () => unignoreRoom(id),
        })),
    ]);

    async function run(id: string, action: () => Promise<void>) {
        pending = id;
        try {
            await action();
        } catch (e) {
            console.error("Failed to change the ignore list", e);
            showErrorToast(t("ignoredUsers.failed"));
        } finally {
            pending = null;
        }
    }
</script>

<div class="space-y-4">
    <p class="text-xs text-zam-textMuted">{t("ignoredUsers.description")}</p>
    {#if entries.length === 0}
        <p class="text-sm text-zam-textMuted text-center py-8">
            {t("ignoredUsers.none")}
        </p>
    {:else}
        <SettingRow title={t("ignoredUsers.enabled")}>
            <ToggleSwitch
                checked={config.enabled}
                onChange={(on) =>
                    void run("enabled", () => setSoftIgnoreEnabled(on))}
                label={t("ignoredUsers.enabled")}
            />
        </SettingRow>
        <div class="space-y-1">
            {#each entries as entry (entry.id)}
                <div class="flex items-center gap-3 p-2 rounded bg-zam-raised">
                    <Avatar
                        src={null}
                        name={entry.label.replace(/^@/, "")}
                        id={entry.id}
                        size={28}
                    />
                    <p
                        class="flex-1 min-w-0 text-sm text-zam-textPrimary font-mono truncate"
                    >
                        {entry.label}
                    </p>
                    <button
                        onclick={() => void run(entry.id, entry.remove)}
                        disabled={pending !== null}
                        class="button button-small button-secondary"
                        >{t("common.stopIgnoring")}</button
                    >
                </div>
            {/each}
        </div>
    {/if}
</div>
