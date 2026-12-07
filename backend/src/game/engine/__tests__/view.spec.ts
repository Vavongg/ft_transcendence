import { getPlayerView } from '../view';
import { submitAction } from '../turn';
import { makeBattle, makeMon, makeMove } from './helpers';

const mv = { type: 'move', moveIndex: 0 } as const;

describe('getPlayerView', () => {
  const secret = makeMove({ id: 'secret-move', name: 'Secret Move' });
  const build = () => makeBattle([makeMon({ moves: [makeMove({ id: 'mine' })] })], [makeMon({ moves: [secret] })]);

  it('donne au joueur ses attaques et ses stats', () => {
    const view = getPlayerView(build(), 0);
    const mine = view.yourSide.team[0];

    expect(mine.moves?.map((m) => m.id)).toEqual(['mine']);
    expect(mine.moves?.[0].currentPp).toBe(10);
    expect(mine.stats?.hp).toBe(175);
    expect(view.you).toBe(0);
  });

  it("cache à l'adversaire les attaques, les PP et les stats", () => {
    const view = getPlayerView(build(), 0);
    const theirs = view.opponentSide.team[0];

    expect('moves' in theirs).toBe(false);
    expect('stats' in theirs).toBe(false);
    const json = JSON.stringify(view.opponentSide);
    expect(json).not.toContain('secret-move');
    expect(json).not.toContain('currentPp');
    // mais pas ce qui se voit à l'écran
    expect(theirs).toMatchObject({ name: 'Mon', currentHp: 175, maxHp: 175, fainted: false });
  });

  it("est symétrique : l'autre joueur voit l'inverse", () => {
    const view = getPlayerView(build(), 1);
    expect(view.you).toBe(1);
    expect(view.yourSide.team[0].moves?.[0].id).toBe('secret-move');
    expect(view.opponentSide.team[0].moves).toBeUndefined();
  });

  it('indique qui doit agir', () => {
    let state = build();
    expect(getPlayerView(state, 0)).toMatchObject({ youMustAct: true, youHaveActed: false });

    state = submitAction(state, 0, mv).state;
    expect(getPlayerView(state, 0)).toMatchObject({ youMustAct: false, youHaveActed: true });
    expect(getPlayerView(state, 1)).toMatchObject({ youMustAct: true, youHaveActed: false });
  });

  it('en phase de remplacement, seul le joueur concerné doit agir', () => {
    const state = build();
    state.phase = 'waiting_switch';
    state.switchRequired = [false, true];

    expect(getPlayerView(state, 0).youMustAct).toBe(false);
    expect(getPlayerView(state, 1).youMustAct).toBe(true);
  });

  it('personne ne doit agir quand le combat est fini', () => {
    const state = build();
    state.phase = 'finished';
    state.winnerId = 'p1';

    expect(getPlayerView(state, 0)).toMatchObject({ youMustAct: false, winnerId: 'p1' });
    expect(getPlayerView(state, 1).youMustAct).toBe(false);
  });

  it('marque les Pokémon KO et reprend les sprites', () => {
    const state = build();
    state.sides[1].team[0].currentHp = 0;
    state.sides[0].team[0].species.sprites = { front: 'f.png', back: 'b.png' };
    const view = getPlayerView(state, 0);

    expect(view.opponentSide.team[0].fainted).toBe(true);
    expect(view.opponentSide.team[0].sprites).toBeNull();
    expect(view.yourSide.team[0].sprites).toEqual({ front: 'f.png', back: 'b.png' });
  });

  it("ne partage aucune référence avec l'état du combat", () => {
    const state = build();
    const view = getPlayerView(state, 0);

    view.yourSide.team[0].currentHp = 1;
    view.yourSide.team[0].types.push('fire');
    view.yourSide.team[0].moves?.pop();

    expect(state.sides[0].team[0].currentHp).toBe(175);
    expect(state.sides[0].team[0].species.types).toEqual(['water']);
    expect(state.sides[0].team[0].moves).toHaveLength(1);
  });
});
