/**
 * Soft ignores (MSC4584): hiding someone's messages here, in the client, so
 * they can still be shown on request. Unlike the account's ignore list ("block"
 * in the UI, utils/ignoredUsers.ts), the server keeps sending the messages.
 *
 * This is the pure part: reading and editing the account data, which rooms it
 * hides, and the push rules that keep ignored people from notifying. SDK-free.
 *
 * The MSC's prose says "deny" where its schema says "ignore"; both are read,
 * and only "ignore" is written.
 */
export const SOFT_IGNORE_TYPE = "net.f0rest.msc4584.soft_ignore_config";

/** Push rules we own; everything after the prefix is a percent-encoded id. */
export const SOFT_IGNORE_RULE_PREFIX = "im.zam.soft_ignore.";

export interface SoftIgnoreConfig {
    enabled: boolean;
    ignoredUsers: ReadonlySet<string>;
    /** Exceptions to an ignored server. */
    allowedUsers: ReadonlySet<string>;
    ignoredRooms: ReadonlySet<string>;
    /** DMs to keep showing though the person is ignored. */
    allowedRooms: ReadonlySet<string>;
    ignoredServers: ReadonlySet<string>;
}

type Content = Record<string, unknown>;

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

function keysWith(value: unknown, ...actions: string[]): Set<string> {
    return new Set(
        Object.entries(record(value))
            .filter(([, v]) => actions.includes(v as string))
            .map(([k]) => k),
    );
}

export function parseSoftIgnore(content: unknown): SoftIgnoreConfig {
    const c = record(content);
    return {
        enabled: c.enabled !== false,
        ignoredUsers: keysWith(c.users, "ignore", "deny"),
        allowedUsers: keysWith(c.users, "allow"),
        ignoredRooms: keysWith(c.rooms, "ignore", "deny"),
        allowedRooms: keysWith(c.rooms, "allow"),
        ignoredServers: keysWith(c.servers, "ignore", "deny"),
    };
}

/** The server part of a user id ("@a:host:8448" gives "host:8448"). */
function serverOf(userId: string): string {
    const colon = userId.indexOf(":");
    return colon === -1 ? "" : userId.slice(colon + 1);
}

/** Whether the config ignores `userId`. Callers leave out the user's own id. */
export function isUserSoftIgnored(
    config: SoftIgnoreConfig,
    userId: string,
): boolean {
    if (!config.enabled) return false;
    if (config.ignoredUsers.has(userId)) return true;
    return (
        config.ignoredServers.has(serverOf(userId)) &&
        !config.allowedUsers.has(userId)
    );
}

/**
 * Rooms to leave out of the lists: the ignored ones, and DMs with nobody but
 * ignored people. `direct` is the `m.direct` content (user id to room ids).
 */
export function softIgnoredRoomIds(
    config: SoftIgnoreConfig,
    direct: unknown,
    ownUserId: string | null,
): Set<string> {
    if (!config.enabled) return new Set();
    const hidden = new Set<string>();
    const kept = new Set<string>();
    for (const [userId, roomIds] of Object.entries(record(direct))) {
        if (!Array.isArray(roomIds)) continue;
        const ignored =
            userId !== ownUserId && isUserSoftIgnored(config, userId);
        for (const id of roomIds)
            if (typeof id === "string") (ignored ? hidden : kept).add(id);
    }
    for (const id of kept) hidden.delete(id);
    for (const id of config.allowedRooms) hidden.delete(id);
    for (const id of config.ignoredRooms) hidden.add(id);
    return hidden;
}

/** `content` with one entry of a map set, or dropped when `action` is null. */
function withEntry(
    content: unknown,
    map: "users" | "rooms" | "servers",
    key: string,
    action: "ignore" | "allow" | null,
): Content {
    const { [key]: _old, ...rest } = record(record(content)[map]);
    return {
        ...record(content),
        [map]: action ? { ...rest, [key]: action } : rest,
    };
}

/**
 * `content` with `userId` ignored or not. Ignoring someone also switches the
 * list back on. Someone on an ignored server needs an exception to be shown.
 */
export function withUserIgnored(
    content: unknown,
    userId: string,
    ignored: boolean,
): Content {
    if (ignored)
        return {
            ...withEntry(content, "users", userId, "ignore"),
            enabled: true,
        };
    const viaServer = parseSoftIgnore(content).ignoredServers.has(
        serverOf(userId),
    );
    return withEntry(content, "users", userId, viaServer ? "allow" : null);
}

export function withoutIgnoredRoom(content: unknown, roomId: string): Content {
    return withEntry(content, "rooms", roomId, null);
}

export function withoutIgnoredServer(
    content: unknown,
    server: string,
): Content {
    return withEntry(content, "servers", server, null);
}

export function withSoftIgnoreEnabled(
    content: unknown,
    enabled: boolean,
): Content {
    return { ...record(content), enabled };
}

export interface SoftIgnoreRule {
    ruleId: string;
    /** Glob for the event's `sender`, which encryption leaves readable. */
    pattern: string;
}

/**
 * One rule per ignored user and server: an override with no actions, so the
 * homeserver neither pushes nor counts their messages, on any device. A push
 * rule can't make an exception, so a server with an allowed user gets none
 * and only the app's own checks silence it.
 */
export function softIgnoreRules(config: SoftIgnoreConfig): SoftIgnoreRule[] {
    if (!config.enabled) return [];
    const exempt = new Set([...config.allowedUsers].map(serverOf));
    return [
        ...[...config.ignoredUsers].map((id) => ({ key: id, pattern: id })),
        ...[...config.ignoredServers]
            .filter((server) => !exempt.has(server))
            .map((server) => ({ key: server, pattern: `*:${server}` })),
    ].map(({ key, pattern }) => ({
        // Rule ids may not contain a slash, and user ids can.
        ruleId: SOFT_IGNORE_RULE_PREFIX + encodeURIComponent(key),
        pattern,
    }));
}

/** What to change for the account's override rules to match the config. */
export function planSoftIgnoreRules(
    existingRuleIds: readonly string[],
    config: SoftIgnoreConfig,
): { add: SoftIgnoreRule[]; remove: string[] } {
    const wanted = softIgnoreRules(config);
    const wantedIds = new Set(wanted.map((r) => r.ruleId));
    const existing = new Set(existingRuleIds);
    return {
        add: wanted.filter((r) => !existing.has(r.ruleId)),
        remove: existingRuleIds.filter(
            (id) =>
                id.startsWith(SOFT_IGNORE_RULE_PREFIX) && !wantedIds.has(id),
        ),
    };
}
