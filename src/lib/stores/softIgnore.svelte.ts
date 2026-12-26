// Soft-ignored users (MSC4584, utils/softIgnore.ts), and the one answer the UI
// needs about a sender: whether to collapse what they wrote, and why.
import {
    fetchSoftIgnoreContent,
    getSoftIgnoreContent,
    onAccountData,
    onSyncPrepared,
    setSoftIgnoreContent,
    syncSoftIgnorePushRules,
} from "$lib/matrix/client";
import { t } from "$lib/i18n";
import { auth } from "$lib/stores/auth.svelte";
import { ignoredUsersState } from "$lib/stores/ignoredUsers.svelte";
import { shouldHideMessage } from "$lib/utils/ignoredUsers";
import {
    SOFT_IGNORE_TYPE,
    isUserSoftIgnored,
    parseSoftIgnore,
    withSoftIgnoreEnabled,
    withUserIgnored,
    withoutIgnoredRoom,
    withoutIgnoredServer,
} from "$lib/utils/softIgnore";

let content = $state.raw<unknown>(undefined);
const config = $derived(parseSoftIgnore(content));

export function softIgnoreConfig() {
    return config;
}

export function isUserIgnored(userId: string): boolean {
    return userId !== auth.userId && isUserSoftIgnored(config, userId);
}

/** Why `senderId`'s messages are collapsed, or null when they aren't. */
export function hiddenSender(
    senderId: string | null | undefined,
): "blocked" | "ignored" | null {
    if (shouldHideMessage(senderId, ignoredUsersState.userIds, auth.userId))
        return "blocked";
    return senderId && isUserIgnored(senderId) ? "ignored" : null;
}

/** What stands in for a hidden sender's text, or null to show the text. */
export function hiddenSenderText(
    senderId: string | null | undefined,
): string | null {
    const why = hiddenSender(senderId);
    if (!why) return null;
    return why === "blocked"
        ? t("messageArea.messageFromABlockedUser")
        : t("ignoredUsers.messageFrom");
}

// Each change edits the content the one before it left, so quick edits in a
// row can't undo each other.
let writes: Promise<unknown> = Promise.resolve();

function change(edit: (current: unknown) => unknown): Promise<void> {
    const run = writes.then(async () => {
        const previous = content ?? (await fetchSoftIgnoreContent());
        const next = edit(previous);
        content = next;
        try {
            await setSoftIgnoreContent(next as Record<string, unknown>);
        } catch (e) {
            if (content === next) content = previous;
            throw e;
        }
    });
    writes = run.catch(() => {});
    return run;
}

/** Ignore someone, or stop. Shown at once, undone if the server refuses. */
export function setUserIgnored(
    userId: string,
    ignored: boolean,
): Promise<void> {
    return change((c) => withUserIgnored(c, userId, ignored));
}

export function setSoftIgnoreEnabled(enabled: boolean): Promise<void> {
    return change((c) => withSoftIgnoreEnabled(c, enabled));
}

export function unignoreRoom(roomId: string): Promise<void> {
    return change((c) => withoutIgnoredRoom(c, roomId));
}

export function unignoreServer(server: string): Promise<void> {
    return change((c) => withoutIgnoredServer(c, server));
}

/**
 * Follow the account data. `onChange` runs whenever the rooms and invites it
 * hides may have changed. Returns a cleanup function.
 */
export function initSoftIgnore(onChange: () => void): () => void {
    const load = () => {
        content = getSoftIgnoreContent();
    };
    load();
    const apply = () => {
        load();
        onChange();
        // Another client may have made the change, so the rules follow it here.
        void syncSoftIgnorePushRules();
    };
    const unsubSync = onSyncPrepared(apply);
    const unsubAccount = onAccountData((type) => {
        if (type === SOFT_IGNORE_TYPE) apply();
    });
    return () => {
        unsubSync();
        unsubAccount();
    };
}
