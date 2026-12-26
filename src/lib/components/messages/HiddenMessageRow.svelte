<script lang="ts">
    // Stands in for a message from a blocked or ignored user.
    import { Ban, EyeOff } from "lucide-svelte";
    import { t } from "$lib/i18n";

    interface Props {
        reason: "blocked" | "ignored";
        onShow: () => void;
    }

    let { reason, onShow }: Props = $props();
</script>

<div class="px-4 py-1.5 flex items-center gap-2 text-xs text-zam-textMuted">
    {#if reason === "blocked"}
        <Ban size={14} class="flex-shrink-0" />
    {:else}
        <EyeOff size={14} class="flex-shrink-0" />
    {/if}
    <span class="italic"
        >{reason === "blocked"
            ? t("messageArea.messageFromABlockedUser")
            : t("ignoredUsers.messageFrom")}</span
    >
    <button onclick={onShow} class="text-zam-accent hover:underline font-medium"
        >{reason === "blocked"
            ? t("messageArea.showBlockedMessage")
            : t("ignoredUsers.showMessage")}</button
    >
</div>
