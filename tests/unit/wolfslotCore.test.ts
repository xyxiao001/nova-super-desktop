import { describe, expect, it } from "vitest";

import {
  availableSlotCredits,
  resolveSlotGuess,
  slotStepDuration,
  calculateSlotPayout,
  createSlotOutcome,
  createSlotPremiumMultiplier,
  createTrainReward,
  getSlotRewardSpinSteps,
  getSlotSpinSteps,
  resolveSlotRound,
  settleSlotLossProtection,
  SLOT_LOSS_PROTECTION_TRIGGER,
  SLOT_PATH,
  type SlotSymbolId,
} from "../../src/apps/wolfslot/wolfslotCore";

const bets = (values: Partial<Record<SlotSymbolId, number>> = {}) => ({
  bar:0,seven:0,star:0,melon:0,bell:0,plum:0,orange:0,apple:0,wolf:0,...values,
});
const sequence = (...values: number[]) => {
  let index = 0;
  return () => values[index++] ?? 0;
};

describe("wolf slot outcomes", () => {
  it("finishes the lamp animation on the selected destination", () => {
    for (const current of [0, 7, 18, 23]) {
      for (const destination of [0, 5, 12, 23]) {
        expect((current + getSlotSpinSteps(current, destination)) % SLOT_PATH.length).toBe(destination);
      }
    }
  });

  it("takes at least one complete lap before each awarded stop", () => {
    expect(getSlotRewardSpinSteps(5, 5)).toBe(SLOT_PATH.length);
    expect((5 + getSlotRewardSpinSteps(5, 12)) % SLOT_PATH.length).toBe(12);
    expect(getSlotRewardSpinSteps(5, 12)).toBeGreaterThanOrEqual(SLOT_PATH.length);
  });

  it("repeats the previous complete bet when GO has no new bet", () => {
    expect(resolveSlotRound({ apple: 0 }, { apple: 5 })).toEqual({ bets: { apple: 5 }, total: 5, repeated: true });
    expect(resolveSlotRound({ bar: 1 }, { apple: 5 })).toEqual({ bets: { bar: 1 }, total: 1, repeated: false });
  });

  it("uses fifteen percent wolf landings and waits to decide the train reward", () => {
    expect(createSlotOutcome(sequence(.849, 0)).kind).toBe("normal");
    const outcome = createSlotOutcome(sequence(.9, .1));
    expect(outcome).toMatchObject({kind:"wolf",special:true,targets:[]});
    expect(SLOT_PATH[outcome.landing]).toBe("wolf");
  });

  it("gives the three highest prizes ten times their previous landing chance", () => {
    expect(SLOT_PATH[createSlotOutcome(sequence(.69, 0)).landing]).toBe("star");
    expect(SLOT_PATH[createSlotOutcome(sequence(.75, 0)).landing]).toBe("seven");
    expect(SLOT_PATH[createSlotOutcome(sequence(.82, 0)).landing]).toBe("bar");
  });

  it("can swallow the train without a reward", () => {
    expect(createTrainReward(9, sequence(.099))).toMatchObject({kind:"eaten",landing:9,targets:[]});
    expect(createTrainReward(9, sequence(.1, 0, 0))).toMatchObject({kind:"train",landing:9});
  });

  it("creates a 4-6 stop consecutive train after the animation", () => {
    const outcome = createTrainReward(9, sequence(.5, .99, .9));
    expect(outcome.kind).toBe("train");
    expect(outcome.targets).toHaveLength(6);
    expect(outcome.targets.every((value, index) => index === 0 || value === (outcome.targets[index - 1] + 1) % SLOT_PATH.length)).toBe(true);
  });

  it("creates the classic big-three symbols", () => {
    const outcome = createTrainReward(21, sequence(.9, 0, 0, 0));
    expect(outcome.kind).toBe("big-three");
    expect(outcome.targets.map((index) => SLOT_PATH[index])).toEqual(["seven", "star", "melon"]);
  });

  it("uses the rebalanced train reward boundaries after the ten percent eaten chance", () => {
    expect(createTrainReward(9, sequence(.599, 0, 0)).kind).toBe("train");
    expect(createTrainReward(9, sequence(.6, 0, 0, 0)).kind).toBe("small-three");
    expect(createTrainReward(9, sequence(.8, 0, 0, 0)).kind).toBe("big-three");
    expect(createTrainReward(9, sequence(.92)).kind).toBe("big-four");
    expect(createTrainReward(9, sequence(.98)).kind).toBe("grand-slam");
  });

  it("keeps non-wolf stops as a normal single result", () => {
    const outcome = createSlotOutcome(sequence(.01, 0));
    expect(outcome).toMatchObject({kind:"normal",landing:5,targets:[5],special:false});
  });

  it("adds every lit target to a special payout", () => {
    const appleTargets = SLOT_PATH.flatMap((symbol, index) => symbol === "apple" ? [index] : []).slice(0, 4);
    expect(calculateSlotPayout(bets({apple:3}), appleTargets, 20)).toBe(60);
  });

  it("uses the multiplier printed on a specific lamp instead of multiplying it by the symbol payout", () => {
    expect(calculateSlotPayout(bets({seven:3}), [14], 40)).toBe(9);
    expect(calculateSlotPayout(bets({bar:2}), [2], 20)).toBe(100);
  });

  it("shares one random 20, 30, or 40 multiplier across seven, star, and bell each round", () => {
    expect(createSlotPremiumMultiplier(sequence(0))).toBe(20);
    expect(createSlotPremiumMultiplier(sequence(.34))).toBe(30);
    expect(createSlotPremiumMultiplier(sequence(.99))).toBe(40);
    expect(calculateSlotPayout(bets({seven:1,star:1,bell:1}), [15,19,1], 30)).toBe(90);
  });

  it("refunds half of accumulated net losses on the fourth losing round", () => {
    let protection = { streak:0, accumulatedLoss:0 };
    for (let round = 1; round < SLOT_LOSS_PROTECTION_TRIGGER; round += 1) {
      const settlement = settleSlotLossProtection(10, 2, protection);
      expect(settlement.compensation).toBe(0);
      protection = settlement.next;
    }
    expect(settleSlotLossProtection(10, 2, protection)).toEqual({
      compensation:16,
      next:{streak:0,accumulatedLoss:0},
    });
  });

  it("resets loss protection after a round that breaks even", () => {
    expect(settleSlotLossProtection(10, 10, {streak:3,accumulatedLoss:24})).toEqual({
      compensation:0,
      next:{streak:0,accumulatedLoss:0},
    });
  });
});

describe("wolf slot controls", () => {
  it("reserves the wager once and separates bonus from spendable credit", () => {
    expect(availableSlotCredits(600, 0, 16)).toBe(584);
    expect(availableSlotCredits(584, 0, 0)).toBe(584);
    const total = 584 + calculateSlotPayout({orange:2}, [11], 20);
    expect(availableSlotCredits(total, 6, 0)).toBe(584);
    const doubled = resolveSlotGuess("big", 13, 6);
    const adjusted = total + doubled.delta;
    expect(availableSlotCredits(adjusted, 7, 0)).toBe(589);
    expect(availableSlotCredits(adjusted, 24, 0)).toBe(572);
    const won = resolveSlotGuess("small", 1, 24);
    expect(won.bonus).toBe(48);
    expect(availableSlotCredits(adjusted + won.delta, won.bonus, 0)).toBe(572);
    expect(availableSlotCredits(adjusted + won.delta, 0, 0)).toBe(620);
  });

  it("loses only the selected bonus on a miss or a seven", () => {
    for (const choice of ["small", "big"] as const) {
      expect(resolveSlotGuess(choice, 7, 12)).toEqual({bonus:0, delta:-12});
    }
    expect(resolveSlotGuess("small", 8, 12).delta).toBe(-12);
    expect(resolveSlotGuess("big", 6, 12).delta).toBe(-12);
    expect(resolveSlotGuess("small", 6, 12).bonus).toBe(24);
    expect(resolveSlotGuess("big", 8, 12).bonus).toBe(24);
  });

  it("accelerates at the start and brakes progressively before landing", () => {
    expect(slotStepDuration(1, 60)).toBeGreaterThan(slotStepDuration(10, 60));
    for (let step = 50; step <= 60; step++) {
      expect(slotStepDuration(step, 60)).toBeGreaterThan(slotStepDuration(step - 1, 60));
    }
  });
});
