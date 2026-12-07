import { applyStatus, canInflictStatus, checkCanAct, effectiveSpeed, residualDamage } from '../status';
import { constRng, makeMon, seq } from './helpers';

describe('canInflictStatus', () => {
  it('refuse si le Pokémon a déjà un statut', () => {
    const mon = makeMon();
    mon.status = 'psn';
    expect(canInflictStatus(mon, 'brn')).toBe(false);
  });

  it('refuse sur un Pokémon KO', () => {
    const mon = makeMon();
    mon.currentHp = 0;
    expect(canInflictStatus(mon, 'brn')).toBe(false);
  });

  it('respecte les immunités de type', () => {
    expect(canInflictStatus(makeMon({ types: ['fire'] }), 'brn')).toBe(false);
    expect(canInflictStatus(makeMon({ types: ['poison'] }), 'psn')).toBe(false);
    expect(canInflictStatus(makeMon({ types: ['steel'] }), 'psn')).toBe(false);
    expect(canInflictStatus(makeMon({ types: ['electric'] }), 'par')).toBe(false);
    expect(canInflictStatus(makeMon({ types: ['ice'] }), 'frz')).toBe(false);
  });

  it('autorise un Pokémon sain non immunisé, et le sommeil sur tout le monde', () => {
    expect(canInflictStatus(makeMon({ types: ['water'] }), 'brn')).toBe(true);
    expect(canInflictStatus(makeMon({ types: ['fire'] }), 'slp')).toBe(true);
  });
});

describe('applyStatus', () => {
  it('pose le statut', () => {
    const mon = makeMon();
    applyStatus(mon, 'par', constRng(0.5));
    expect(mon.status).toBe('par');
    expect(mon.sleepTurnsLeft).toBe(0);
  });

  it('tire une durée de sommeil entre 2 et 4', () => {
    const low = makeMon();
    applyStatus(low, 'slp', constRng(0));
    expect(low.sleepTurnsLeft).toBe(2);

    const high = makeMon();
    applyStatus(high, 'slp', constRng(0.99));
    expect(high.sleepTurnsLeft).toBe(4);
  });
});

describe('effectiveSpeed', () => {
  it('divise la vitesse par 2 si paralysé', () => {
    const mon = makeMon();
    expect(effectiveSpeed(mon)).toBe(120);
    mon.status = 'par';
    expect(effectiveSpeed(mon)).toBe(60);
  });
});

describe('residualDamage', () => {
  it('brûlure = 1/16 des PV max, poison = 1/8', () => {
    const mon = makeMon(); // 175 PV
    mon.status = 'brn';
    expect(residualDamage(mon)).toBe(10);
    mon.status = 'psn';
    expect(residualDamage(mon)).toBe(21);
  });

  it('vaut 0 sans statut ou avec un statut sans dégâts', () => {
    const mon = makeMon();
    expect(residualDamage(mon)).toBe(0);
    mon.status = 'par';
    expect(residualDamage(mon)).toBe(0);
  });

  it('inflige au moins 1', () => {
    const mon = makeMon();
    mon.stats.hp = 5;
    mon.status = 'brn';
    expect(residualDamage(mon)).toBe(1);
  });
});

describe('checkCanAct', () => {
  it('un Pokémon sain agit sans tirage', () => {
    const rng = jest.fn(() => 0);
    expect(checkCanAct(makeMon(), rng)).toEqual({ canAct: true, cured: undefined });
    expect(rng).not.toHaveBeenCalled();
  });

  it('sommeil : perd son tour tant que le compteur est > 0, puis se réveille et agit', () => {
    const mon = makeMon();
    mon.status = 'slp';
    mon.sleepTurnsLeft = 2;

    expect(checkCanAct(mon, constRng(0.5))).toEqual({ canAct: false, reason: 'slp' });
    expect(mon.sleepTurnsLeft).toBe(1);

    expect(checkCanAct(mon, constRng(0.5))).toEqual({ canAct: true, cured: 'slp' });
    expect(mon.status).toBeNull();
  });

  it('gel : reste gelé sauf si le tirage est < 20 %', () => {
    const frozen = makeMon();
    frozen.status = 'frz';
    expect(checkCanAct(frozen, constRng(0.5))).toEqual({ canAct: false, reason: 'frz' });
    expect(frozen.status).toBe('frz');

    expect(checkCanAct(frozen, constRng(0.1))).toEqual({ canAct: true, cured: 'frz' });
    expect(frozen.status).toBeNull();
  });

  it('paralysie : 25 % de ne pas agir', () => {
    const mon = makeMon();
    mon.status = 'par';
    expect(checkCanAct(mon, constRng(0.1))).toMatchObject({ canAct: false, reason: 'par' });
    expect(checkCanAct(mon, constRng(0.5))).toMatchObject({ canAct: true });
    expect(mon.status).toBe('par'); // la paralysie ne disparaît pas
  });

  it('un Pokémon qui dégèle ne subit pas de test de paralysie', () => {
    const rng = seq(0.1); // dégel réussi
    const mon = makeMon();
    mon.status = 'frz';
    expect(checkCanAct(mon, rng)).toEqual({ canAct: true, cured: 'frz' });
  });
});
