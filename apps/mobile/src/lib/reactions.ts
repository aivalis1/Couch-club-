/** Reactions on group chat messages, in the order the picker shows them. */
export const REACTIONS = [
  { kind: 'like', emoji: '👍', label: 'Like' },
  { kind: 'dislike', emoji: '👎', label: 'Dislike' },
  { kind: 'love', emoji: '❤️', label: 'Love' },
  { kind: 'laugh', emoji: '😂', label: 'Laugh' },
  { kind: 'wow', emoji: '😮', label: 'Wow' },
  { kind: 'sad', emoji: '😢', label: 'Sad' },
] as const;

export type ReactionKind = (typeof REACTIONS)[number]['kind'];

export interface MessageReaction {
  kind: ReactionKind;
  userId: string;
  name: string;
  mine: boolean;
}

export const myReaction = (reactions: MessageReaction[]): ReactionKind | undefined => reactions.find((r) => r.mine)?.kind;

/** The reactions with yours set to kind, or taken off (null). Each person has at most one. */
export function withMyReaction(reactions: MessageReaction[], kind: ReactionKind | null, me: string): MessageReaction[] {
  const others = reactions.filter((r) => !r.mine);
  return kind ? [...others, { kind, userId: me, name: 'You', mine: true }] : others;
}

export interface ReactionGroup {
  kind: ReactionKind;
  emoji: string;
  label: string;
  count: number;
  mine: boolean;
  /** Who reacted, you first. */
  names: string[];
}

/** One entry per kind of reaction someone used, in the picker's order. */
export function groupReactions(reactions: MessageReaction[]): ReactionGroup[] {
  return REACTIONS.flatMap((r) => {
    const who = reactions.filter((x) => x.kind === r.kind);
    if (!who.length) return [];
    const mine = who.some((x) => x.mine);
    const names = who.filter((x) => !x.mine).map((x) => x.name).sort((a, b) => a.localeCompare(b));
    return [{ ...r, count: who.length, mine, names: mine ? ['You', ...names] : names }];
  });
}
