// Teams are in-memory identity snapshots. Do not match names, ID prefixes or array positions.
export function category(row) {
  if (row.provider === "codex" && row.status === "unknown") return row.recent ? "recent" : "registered";
  return row.status;
}

// The watch is a union of distinct signals. It never upgrades a hint to a running task.
export function matchesStatus(row, filter) {
  if (filter === "watch") return ["busy", "waiting", "active_hint"].includes(row.status);
  return !filter || category(row) === filter;
}

// Filter the display only. A pinned team and its receipts still refer to the full roster.
export function visibleRoster(rows, { codexOnly, activeCodex, workingCodex }) {
  return rows.filter((row) => {
    if (row.provider !== "codex") return !codexOnly;
    if (workingCodex) return row.status === "busy";
    return !activeCodex || row.status === "busy" || row.status === "active_hint";
  });
}

// A refresh may retain cached history on the map. Only list explicit waits from a completed scan.
export function waitingCodex(rows, { activeCodex, workingCodex, recentState, offline }) {
  if (!(activeCodex || workingCodex) || offline || recentState !== "ready") return [];
  return rows
    .filter((row) => row.provider === "codex" && row.status === "waiting")
    .map(({ id, name }) => ({ id, name }));
}

// With no search results or no connections the dashboard has separate guidance.
// For an empty filtered view, clear the status and widen only the scope that blocks all rows.
export function emptyRosterRecovery(rows, scope) {
  if (!rows.length) return null;
  if (visibleRoster(rows, scope).length) return { clear: "status" };
  const codex = rows.filter((row) => row.provider === "codex");
  if (!codex.length) return { clear: "platform" };
  // Offer just the inferred matches before exposing the whole history.
  if (scope.workingCodex && scope.recentState === "ready") {
    const hints = codex.filter((row) => row.status === "active_hint").length;
    if (hints) return { clear: "working", hints };
  }
  return { clear: "activity", hidden: codex.length };
}

function codexFilter({ workingCodex, activeCodex }) {
  if (workingCodex === true) return " --working-codex";
  return activeCodex === true ? " --active-codex" : "";
}

// The demo and practice can show a command, but cannot start discovery or enable messaging.
export function readOnlyCommand(options) {
  const launcher = options.windows === true ? "py -3" : "python3";
  return launcher + " pipyard.py serve --live" + codexFilter(options) + " --open";
}

function matches(id, roster) {
  return roster.filter((row) => row.id === id);
}

const eligible = (row) => row.canSend === true && !row.recent && row.status !== "offline";
const fullId = (id) => typeof id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);

// null keeps ordinary text search. A full ID must never fall back to a mention in another title.
export function sessionLookup(query, roster, visible = roster) {
  const id = query.trim().toLowerCase();
  if (!fullId(id)) return null;
  if (matches(id, roster).length !== 1) return [];
  return matches(id, visible);
}

// Use after sessionLookup. Keep a pasted UUID out of title matching, and avoid
// matching a project number in an unrelated session's ID or terminal number.
export function memberKeywords(query) {
  const terms = [...new Set(query.toLowerCase().trim().split(/\s+/u))];
  if (terms.some(fullId)) return () => false;
  return (row, platform) => {
    const fields = [row.name, row.task, row.provider, platform, row.via];
    if (terms.length === 1) fields.push(row.id, row.tty);
    const text = fields.join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  };
}

// Search changes the displayed rows, but the selection keeps its original order.
export function reviewPicks(picks, roster, results) {
  const found = new Set(results.map(({ id }) => id));
  return [...picks].map((id) => {
    const rows = matches(id, roster);
    const outside = !found.has(id);
    if (rows.length !== 1) return { id, outside, unresolved: true };
    const { name, provider, manual } = rows[0];
    return { id, name, provider, manual: manual === true, outside };
  });
}

// Compare the original note recipients with both the selection and the full roster.
// Search can hide a recipient, but a removed pick must never rejoin an open draft.
export function sameDraftPicks(original, picks, roster) {
  const ids = [...picks];
  if (!original.length || original.length !== ids.length) return false;
  return original.every(({ id, name, provider, manual, unresolved }, index) => {
    if (unresolved || id !== ids[index] || !name || !provider) return false;
    const rows = matches(id, roster);
    if (rows.length !== 1 || !eligible(rows[0])) return false;
    const row = rows[0];
    return row.name === name && row.provider === provider && (row.manual === true) === manual;
  });
}

// One explicit handoff within the current page. No recipient, plan or storage state.
export function noteDraft() {
  let text = "";
  return {
    get pending() {
      return text !== "";
    },
    peek() {
      return text;
    },
    keep(value) {
      if (text || typeof value !== "string" || !value.trim()) return false;
      text = value;
      return true;
    },
    take(current) {
      if (current !== "" || !text) return null;
      const saved = text;
      text = "";
      return saved;
    },
    discard() {
      text = "";
    },
  };
}

// Check for duplicate IDs across the full roster, including rows hidden by the activity filter.
function teamPool(rows, recentState) {
  const counts = new Map();
  for (const { id } of rows) counts.set(id, (counts.get(id) || 0) + 1);
  return rows.filter(
    (row) =>
      fullId(row.id) && counts.get(row.id) === 1 &&
      typeof row.name === "string" && row.name.trim() &&
      ["codex", "claude", "worker"].includes(row.provider) &&
      (!row.recent || (row.provider === "codex" && row.recent === true && recentState === "ready")),
  );
}

// Results are original rows in the current view. A hidden duplicate still
// invalidates an identity, even when its name does not match the query.
export function eligibleMembers(roster) {
  return new Set(teamPool(roster).filter(eligible));
}

// Membership is a local identity snapshot, never a reservation or a delivery grant.
// Only registered Codex rows lack the recent flag. An unsupported idle Claude pane
// remains view-only. Busy workers (including manual mailboxes) can join a draft.
function pinnable(row) {
  if (eligible(row)) return true;
  if (row.canSend !== false || row.recent || row.status === "offline" ||
      !fullId(row.id) || typeof row.name !== "string" || !row.name.trim()) return false;
  return row.provider === "codex" ||
    (["claude", "worker"].includes(row.provider) && ["busy", "waiting"].includes(row.status));
}

export function pinnableMembers(roster) {
  return new Set(teamPool(roster).filter(pinnable));
}

const discoversCodex = (state) => ["ready", "loading", "unavailable"].includes(state);

// A person can fill either seat from an interactive terminal. Never turn a roster
// name into shell input, even when an existing mailbox already uses a suggested name.
function manualJoins(rows, ready, launcher, workerState) {
  if (!["empty", "found"].includes(workerState)) return null;
  if (ready >= 2) return [];
  const used = new Set();
  for (const row of rows) {
    if (typeof row.name === "string") used.add(row.name.trim().toLowerCase());
  }
  const commands = [];
  for (let n = 1; commands.length < 2 - ready; n++) {
    const name = n === 1 ? "Me" : n === 2 ? "Reviewer" : "Guest" + n;
    if (!used.has(name.toLowerCase())) commands.push(launcher + " pipyard.py join " + name);
  }
  return commands;
}

// A running dashboard keeps its actual activity scope, even without recent discovery.
// Distinguish an unavailable worker registry from a team that's already large enough.
export function liveMailboxCommands(rows, { windows, workerState, activeCodex, workingCodex }) {
  const pool = teamPool(rows).filter(eligible);
  const ready = visibleRoster(pool, { activeCodex, workingCodex }).length;
  return manualJoins(rows, ready, windows === true ? "py -3" : "python3", workerState);
}

// Preview a manual restart. Search, status and platform filters are local to the old tab.
function restartScope({ recentState, activeCodex, workingCodex }) {
  if (!discoversCodex(recentState)) return {};
  return { activeCodex: activeCodex === true, workingCodex: workingCodex === true };
}

// Without a scan there is nothing to expand. Offer instructions, not a change of scope.
export function suggestCodexLookup(check, query, matches) {
  return matches === 0 && !!query.trim() && ["empty", "found"].includes(check?.code) &&
    check.recentState === undefined;
}

// A retry is local to a single candidate search. Never use hidden matches to decide
// whether to offer it. The map and the restart command keep the original scope.
export function candidateScope(options, query, retryFor) {
  const limited = options.activeCodex === true || options.workingCodex === true;
  const canRetry = limited && options.recentState === "ready" && !!query.trim();
  const expanded = canRetry && retryFor === query;
  return { canRetry, expanded, view: expanded ? { recentState: "ready" } : options };
}

export function teamLaunch(rows, options) {
  const { windows, recentState, workerState } = options;
  const view = restartScope(options);
  const scope = codexFilter(view) || (discoversCodex(recentState) ? " --recent-codex" : "");
  const launcher = windows === true ? "py -3" : "python3";
  const candidates = teamPool(rows, recentState).filter(eligible);
  const ready = visibleRoster(candidates, view).length;
  return {
    ready,
    hidden: candidates.length - ready,
    command: launcher + " pipyard.py serve --live" + scope + " --send --open",
    joins: manualJoins(rows, ready, launcher, workerState) ?? [],
  };
}

// The count and restart command stay anonymous. Project names only for an explicit review.
export function teamCandidates(rows, options) {
  const pool = teamPool(rows, options.recentState);
  const rank = (reason) => reason === "ready" ? 0 : reason === "unbound" ? 1 : 2;
  return visibleRoster(pool, restartScope(options))
    .map((row) => ({
      name: row.name,
      id: row.id,
      provider: row.provider,
      recent: row.recent === true,
      manual: row.manual === true,
      reason: pickReason(row),
    }))
    .sort((a, b) => rank(a.reason) - rank(b.reason));
}

// A registered Codex thread may accept queued work even while it is running.
export function pickReason(row) {
  if (eligible(row)) return "ready";
  if (row.provider === "codex" && row.recent === true) return "unbound";
  if (["busy", "waiting", "offline"].includes(row.status)) return row.status;
  return "view";
}

// Presentation only. The candidate list already has a reason but omits canSend.
export function codexReadiness(row, { code, writable, reason = pickReason(row) }) {
  if (row.provider !== "codex" || row.recent || reason === "offline") return null;
  if (code === "cli_missing") return reason === "ready" ? null : "cli_missing";
  if (reason !== "ready") return null;
  if (writable === false) return "readonly";
  return writable === true && row.status === "busy" ? "queue" : null;
}

// Only suggest registration for the same, uniquely identified thread after a completed scan.
// The command never interpolates its title, which may contain arbitrary shell characters.
export function bindCommand(member, roster, { recentState, windows, offline }) {
  if (offline || recentState !== "ready" || pickReason(member) !== "unbound") return "";
  const { id } = member;
  if (!fullId(id)) return "";
  const rows = matches(id, roster);
  if (rows.length !== 1 || rows[0].name !== member.name || pickReason(rows[0]) !== "unbound") return "";
  const cli = windows === true ? "py -3" : "python3";
  return cli + " pipyard.py bind " + id + ' "Codex ' + id.slice(0, 8) + "-" + id.slice(-4) + '"';
}

export function pinTeam(label, ids, roster) {
  const name = typeof label === "string" ? label.trim() : "";
  if (!name || Array.from(name).length > 32) throw new RangeError("Use a name of 1–32 characters");
  if (!Array.isArray(ids) || ids.length < 2 || ids.length > 6 || new Set(ids).size !== ids.length)
    throw new RangeError("Select 2–6 distinct villagers");
  // Keep the reply mode local. The delivery API accepts only the three identity fields.
  const manualIds = new Set();
  const members = ids.map((id) => {
    const rows = matches(id, roster);
    if (rows.length !== 1 || !pinnable(rows[0])) throw new RangeError("Check team membership");
    const { provider, name } = rows[0];
    if (![id, provider, name].every((s) => typeof s === "string" && s.length > 0))
      throw new RangeError("Incomplete identity");
    if (provider === "worker" && rows[0].manual === true) manualIds.add(id);
    return { id, provider, name };
  });
  return manualIds.size ? { label: name, members, manualIds } : { label: name, members };
}

// A team-name hit takes priority. A search for a person can still lead back to
// ongoing discussions, without counting unrelated pins as search results.
export function partitionPins(pins, query, hidePins) {
  const hits = pins.filter(({ title }) => title.toLowerCase().includes(query));
  const visible = hidePins ? [] : hits;
  const candidates = hits.length ? (hidePins ? hits : []) : pins;
  return { visible, hidden: candidates.filter((pin) => pin.resume), matched: !!hits.length };
}

function sameIdentity(member, row, manual = member.manual === true) {
  return member.id === row.id && member.provider === row.provider && member.name === row.name &&
    (member.provider !== "worker" || (row.manual === true) === manual);
}

function samePinnedIdentity(team, member, row) {
  return sameIdentity(member, row, !!team.manualIds?.has(member.id));
}

// Recheck the full roster before saving a draft team. A filter may hide a
// duplicate or a previously selected seat, but can never resolve ambiguity.
export function canPinTeam(team, roster, scope = {}) {
  const view = scope || {};
  const candidates = visibleRoster([...pinnableMembers(roster)], view);
  const { members } = team;
  return members.length >= 2 && members.length <= 6 &&
    new Set(members.map(({ id }) => id)).size === members.length &&
    members.every((member) => candidates.some((row) =>
      samePinnedIdentity(team, member, row) && matchesStatus(row, view.filter)));
}

// Old seats may be off the map. Keep their exact identities and order, never
// substitute a name match. Only new seats need to be selectable right now.
export function expandTeam(team, additions, roster, visible) {
  const size = team.members.length;
  if (!additions.length || size < 2 || size + additions.length > 6) return null;
  const ids = new Set(team.members.map((m) => m.id));
  if (ids.size !== size) return null;
  const members = [...team.members];
  const manualIds = new Set(team.manualIds);
  const available = pinnableMembers(roster);
  for (const choice of additions) {
    const row = visible.find((a) => a.id === choice.id);
    if (ids.has(choice.id) || !available.has(row) || !sameIdentity(choice, row)) return null;
    const { id, provider, name } = row;
    ids.add(id);
    members.push({ id, provider, name });
    if (provider === "worker" && row.manual === true) manualIds.add(id);
  }
  return manualIds.size ? { members, manualIds } : { members };
}

// Keep a detail page on the person who was selected. A task can change
// status, but a replacement or duplicate must never inherit the open page.
export function detailMember(original, roster, visible = roster) {
  if (!original) return null;
  const rows = matches(original.id, roster);
  if (rows.length !== 1 || !sameIdentity(original, rows[0])) return null;
  return visible.includes(rows[0]) ? rows[0] : null;
}

// Use only a unique, visible sessionLookup or detailMember result. Reading an existing
// discussion does not require everyone to be online. Sending still does.
export function memberDiscussions(pins, exact) {
  if (exact?.length !== 1 || !fullId(exact[0]?.id)) return [];
  return pins.filter(({ team, resume }) =>
    resume && team.members.some((member) => samePinnedIdentity(team, member, exact[0])),
  );
}

// Review hidden recipients before starting. Drafts and previous rounds have their own shortcuts.
export function canStartFromPin({ ready, filteredSeats = [] }, { live, writable, offline, practice }) {
  return live && writable && !offline && !practice && ready && !filteredSeats.length;
}

// A roster update can remove picks but cannot add or reorder them. Only offer
// repair for a strict subsequence of this review's original, still eligible seats.
export function restorableSeats(inspection, picks, mode) {
  if (!canStartFromPin(inspection, mode)) return [];
  const { members } = inspection;
  const kept = [...picks];
  if (kept.length >= members.length) return [];
  const missing = [];
  let cursor = 0;
  for (const [seat, member] of members.entries()) {
    if (member.id === kept[cursor]) cursor++;
    else missing.push(seat);
  }
  return cursor === kept.length ? missing : [];
}

export function inspectTeam(team, roster, scope) {
  const filteredSeats = [];
  const members = team.members.map((member, seat) => {
    const { id, name, provider } = member;
    const rows = matches(id, roster);
    let reason = "ready";
    if (!rows.length) reason = "missing";
    else if (rows.length !== 1) reason = "ambiguous";
    else if (!samePinnedIdentity(team, member, rows[0])) reason = "changed";
    else if (!eligible(rows[0])) reason = "unavailable";
    // The map filter never changes delivery. Only describe seats after an exact identity match.
    else if (scope && (!visibleRoster(rows, scope).length || !matchesStatus(rows[0], scope.filter)))
      filteredSeats.push(seat);
    return { id, name, provider, reason };
  });
  const ready = members.every((m) => m.reason === "ready");
  const result = { ready, members };
  if (scope) result.filteredSeats = ready ? filteredSeats : [];
  return result;
}

// Explain a paused discussion using only the original seat numbers. A stale
// roster cannot tell us which member is unavailable during a connection outage.
export function discussionPause(team, roster, { offline, writable }) {
  if (offline) return { kind: "disconnected", seats: [] };
  if (!writable) return { kind: "readonly", seats: [] };
  const { ready, members } = inspectTeam(team, roster);
  if (ready) return null;
  const seats = [];
  for (const [seat, member] of members.entries()) {
    let { reason } = member;
    if (reason === "ready") continue;
    // Only an exact, unique identity match can explain an unavailable seat.
    if (reason === "unavailable") {
      const row = roster.find((entry) => entry.id === member.id);
      reason = pickReason(row);
      if (team.manualIds?.has(member.id) && row.status === "waiting" && row.canSend === false && !row.recent)
        reason = "mailbox";
    }
    seats.push({ seat, reason });
  }
  return { kind: seats.every((item) => item.reason === "mailbox") ? "manual" : "members", seats };
}
