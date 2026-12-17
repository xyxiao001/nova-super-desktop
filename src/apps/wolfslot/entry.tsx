"use client";

import "./wolfslot.css";

import { useEffect, useMemo, useRef, useState, useLayoutEffect, type ComponentProps, type CSSProperties } from "react";
import { playNovaSound } from "../../../app/novaSettings";
import {
  subscribeWindowClosing,
  useWindowInstance,
} from "../../platform/windows/WindowRuntime";
import {
  loadGameProgress,
  saveGameProgress,
  subscribeGameReset,
  touchGame,
} from "../games/shared/gameStorage";
import {
  awardGameCoins,
  readGameCoins,
  spendGameCoins,
  subscribeGameCoins,
} from "../games/shared/gameCoins";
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
  SLOT_CELL_MULTIPLIERS,
  SLOT_MULTIPLIERS,
  SLOT_PATH,
  type SlotLossProtection,
  type SlotOutcome,
  type SlotSymbolId,
} from "./wolfslotCore";

type SymbolId = Exclude<SlotSymbolId, "wolf">;
type BetMap = Record<SymbolId, number>;
type SlotProgress = {
  credits: number;
  bets: BetMap;
  lastBets: BetMap;
  roomMultiplier: number;
  lossProtection?: SlotLossProtection;
};

const SYMBOLS: { id: SymbolId; mark: string; label: string }[] = [
  { id: "bar", mark: "BAR", label: "BAR" },
  { id: "seven", mark: "7", label: "Seven" },
  { id: "star", mark: "★★", label: "双星" },
  { id: "bell", mark: "🔔", label: "铃铛" },
  { id: "melon", mark: "🍉", label: "西瓜" },
  { id: "plum", mark: "●", label: "李子" },
  { id: "orange", mark: "🍊", label: "橙子" },
  { id: "apple", mark: "🍎", label: "苹果" },
];
const PATH = SLOT_PATH;
const CELL_BADGES = Object.fromEntries(
  Object.entries(SLOT_CELL_MULTIPLIERS).map(([index, multiplier]) => [index, `×${multiplier}`]),
) as Partial<Record<number, string>>;
const EMPTY_BETS = Object.fromEntries(SYMBOLS.map((symbol) => [symbol.id, 0])) as Record<SymbolId, number>;
const cellPosition = (index: number) => {
  if (index < 7) return { row: 1, column: index + 1 };
  if (index < 12) return { row: index - 5, column: 7 };
  if (index < 19) return { row: 7, column: 19 - index };
  return { row: 25 - index, column: 1 };
};

function RepeatButton({ onPress, ...props }: ComponentProps<"button"> & { onPress: () => void | false }) {
  const [held, setHeld] = useState(false);
  const press = useRef(onPress);
  useLayoutEffect(() => { press.current = onPress; }, [onPress]);
  useEffect(() => {
    if (!held || props.disabled) return;
    let timer: number;
    const repeat = () => {
      if (press.current() === false) return;
      timer = window.setTimeout(repeat, 90);
    };
    timer = window.setTimeout(repeat, 350);
    const release = () => setHeld(false);
    window.addEventListener("blur", release);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("blur", release);
    };
  }, [held, props.disabled]);
  return <button type="button" {...props}
    onPointerDown={(event) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setHeld(onPress() !== false);
    }}
    onPointerUp={() => setHeld(false)}
    onLostPointerCapture={() => setHeld(false)}
    onClick={(event) => { if (event.detail === 0) onPress(); }}
  />;
}

function Meter({ value }: { value: number }) {
  return <strong key={value}><i aria-hidden="true">{"0".repeat(Math.max(0, 7 - String(value).length))}</i>{value}</strong>;
}

export default function WolfSlotGame() {
  const windowInstance = useWindowInstance();
  const [restored] = useState(() => loadGameProgress<SlotProgress>("wolfslot"));
  const [coins, setCoins] = useState(readGameCoins);
  const [credits, setCredits] = useState(restored?.credits ?? 0);
  const [bets, setBets] = useState<BetMap>(restored?.bets ?? EMPTY_BETS);
  const [lastBets, setLastBets] = useState<BetMap>(restored?.lastBets ?? EMPTY_BETS);
  const [entered, setEntered] = useState(false);
  const [transferAmount, setTransferAmount] = useState(100);
  const [roomMultiplier, setRoomMultiplier] = useState(restored?.roomMultiplier ?? 1);
  const [selectedMultiplier, setSelectedMultiplier] = useState(restored?.roomMultiplier ?? 1);
  const [active, setActive] = useState(0);
  const [bonus, setBonus] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [message, setMessage] = useState("选择图案下注，再按 GO");
  const [betUnit, setBetUnit] = useState(1);
  const [winnerIndices, setWinnerIndices] = useState<number[]>([]);
  const [specialOutcome, setSpecialOutcome] = useState<SlotOutcome | null>(null);
  const [trainRunning, setTrainRunning] = useState(false);
  const [lastRoll, setLastRoll] = useState<number | null>(null);
  const [lossProtection, setLossProtection] = useState<SlotLossProtection>(
    restored?.lossProtection ?? { streak:0, accumulatedLoss:0 },
  );
  const [premiumMultiplier, setPremiumMultiplier] = useState<number | null>(null);
  const [premiumSelecting, setPremiumSelecting] = useState(false);
  const [grandSlamFlash, setGrandSlamFlash] = useState(false);
  const [guessing, setGuessing] = useState(false);
  const timers = useRef<number[]>([]);
  const creditsRef = useRef(credits);
  const roomMultiplierRef = useRef(roomMultiplier);
  const totalBet = useMemo(() => Object.values(bets).reduce((sum, value) => sum + value, 0), [bets]);
  const lastBetTotal = useMemo(() => Object.values(lastBets).reduce((sum, value) => sum + value, 0), [lastBets]);
  const wagerUnit = betUnit * roomMultiplier;

  const available = availableSlotCredits(credits, bonus, spinning ? 0 : totalBet);
  const showingLast = totalBet === 0 && lastBetTotal > 0;
  const shownBets = showingLast ? lastBets : bets;
  const busy = spinning || guessing;
  const schedule = (callback: () => void, delay: number) => {
    timers.current.push(window.setTimeout(callback, delay));
  };
  const clearTimers = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };
  const changeCredits = (amount: number) => {
    const next = creditsRef.current + amount;
    creditsRef.current = next;
    setCredits(next);
  };
  const reset = () => {
    clearTimers();
    if (creditsRef.current > 0) awardGameCoins(creditsRef.current);
    creditsRef.current = 0;
    setCredits(0);
    setEntered(false);
    setBets(EMPTY_BETS);
    setLastBets(EMPTY_BETS);
    setActive(0);
    setBonus(0);
    setSpinning(false);
    setGuessing(false);
    setBetUnit(1);
    setRoomMultiplier(1);
    setSelectedMultiplier(1);
    setWinnerIndices([]);
    setSpecialOutcome(null);
    setTrainRunning(false);
    setLastRoll(null);
    setPremiumMultiplier(null);
    setPremiumSelecting(false);
    setGrandSlamFlash(false);
    setLossProtection({ streak:0, accumulatedLoss:0 });
    setMessage("选择图案下注，再按 GO");
    touchGame("wolfslot");
  };

  useEffect(() => {
    touchGame("wolfslot");
    return subscribeGameReset("wolfslot", reset);
  }, []);
  useEffect(() => subscribeGameCoins(() => setCoins(readGameCoins())), []);
  useEffect(() => { creditsRef.current = credits; }, [credits]);
  useEffect(() => { roomMultiplierRef.current = roomMultiplier; }, [roomMultiplier]);
  useEffect(() => {
    saveGameProgress<SlotProgress>("wolfslot", { credits, bets, lastBets, roomMultiplier, lossProtection });
  }, [bets, credits, lastBets, lossProtection, roomMultiplier]);
  useEffect(() => subscribeWindowClosing(windowInstance.id, () => {
    const refundable = creditsRef.current;
    if (refundable > 0) awardGameCoins(refundable);
    creditsRef.current = 0;
    saveGameProgress<SlotProgress>("wolfslot", { credits: 0, bets: EMPTY_BETS, lastBets: EMPTY_BETS, roomMultiplier: roomMultiplierRef.current, lossProtection:{ streak:0, accumulatedLoss:0 } });
  }), [windowInstance.id]);
  useEffect(() => clearTimers, []);

  const scoreUp = () => {
    if (!spendGameCoins(transferAmount)) {
      setMessage("大厅金币不足，请先返回大厅重置");
      playNovaSound("error");
      return;
    }
    changeCredits(transferAmount);
    roomMultiplierRef.current = selectedMultiplier;
    setRoomMultiplier(selectedMultiplier);
    setBets(EMPTY_BETS);
    setLastBets(EMPTY_BETS);
    setLossProtection({ streak:0, accumulatedLoss:0 });
    setEntered(true);
    setMessage(`上分 ${transferAmount}，进入 ×${selectedMultiplier} 场`);
    playNovaSound("success");
  };
  const continueGame = () => {
    setEntered(true);
    setMessage("继续使用机内积分");
    playNovaSound("open");
  };
  const scoreDown = () => {
    if (spinning) return;
    if (credits > 0) awardGameCoins(credits);
    creditsRef.current = 0;
    setCredits(0);
    setBets(EMPTY_BETS);
    setLastBets(EMPTY_BETS);
    setBonus(0);
    setWinnerIndices([]);
    setSpecialOutcome(null);
    setLossProtection({ streak:0, accumulatedLoss:0 });
    setEntered(false);
    setLastRoll(null);
    setPremiumMultiplier(null);
    setMessage("已下分，积分退回游戏大厅");
    playNovaSound("success");
  };

  const addBet = (id: SymbolId): false | void => {
    if (spinning) return;
    if (credits < totalBet + wagerUnit) {
      setMessage("机内积分不足，请先下分后重新上分");
      playNovaSound("error");
      return false;
    }
    setWinnerIndices([]);
    setSpecialOutcome(null);
    setLastRoll(null);
    setGrandSlamFlash(false);
    setMessage(`${SYMBOLS.find((item) => item.id === id)!.label} +${wagerUnit}`);
    setBets((current) => ({ ...current, [id]: current[id] + wagerUnit }));
    playNovaSound("move");
  };
  const addAll = (): false | void => {
    if (spinning) return;
    const required = totalBet + SYMBOLS.length * wagerUnit;
    if (credits < required) {
      setMessage("机内积分不足，请先下分后重新上分");
      playNovaSound("error");
      return false;
    }
    setWinnerIndices([]);
    setSpecialOutcome(null);
    setLastRoll(null);
    setBets((current) => Object.fromEntries(SYMBOLS.map(({ id }) => [id, current[id] + wagerUnit])) as Record<SymbolId, number>);
    setMessage(`×${roomMultiplier} 场 · 全部图案 +${wagerUnit}`);
    playNovaSound("move");
  };
  const changeBetUnit = (direction: number) => {
    if (spinning) return;
    const units = [1, 5, 10];
    setBetUnit((current) => units[Math.max(0, Math.min(units.length - 1, units.indexOf(current) + direction))]);
    playNovaSound("move");
  };
  const adjustBonus = (amount: number) => {
    setBonus(bonus + amount);
    setLastRoll(null);
    setMessage(bonus + amount ? "猜中翻倍 · 7 点输" : "奖金已收回");
    playNovaSound("move");
  };
  const spin = () => {
    if (spinning) return;
    if (bonus > 0) {
      setMessage(`已收分 +${bonus} · GO 复投`);
      setBonus(0);
      setLastRoll(null);
      setWinnerIndices([]);
      setSpecialOutcome(null);
      playNovaSound("success");
      return;
    }
    const round = resolveSlotRound(bets, lastBets);
    if (!round.total) {
      setMessage("先点击下方图案下注");
      playNovaSound("error");
      return;
    }
    if (credits < round.total) {
      setMessage("机内积分不足，请先下分后重新上分");
      playNovaSound("error");
      return;
    }
    clearTimers();
    changeCredits(-round.total);
    if (!round.repeated) setLastBets({ ...bets });
    setMessage(round.repeated ? `复投 ${round.total}，灯轮转动中…` : `下注 ${round.total}，灯轮转动中…`);
    setBonus(0);
    setSpinning(true);
    setWinnerIndices([]);
    setSpecialOutcome(null);
    setLastRoll(null);
    playNovaSound("open");
    const roundPremiumMultiplier = createSlotPremiumMultiplier();
    const outcome = createSlotOutcome();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const destination = outcome.landing;
    const steps = getSlotSpinSteps(active, destination);
    const delays = reducedMotion ? [240] : Array.from({ length: steps }, (_, i) => slotStepDuration(i + 1, steps));
    setPremiumSelecting(true);
    schedule(() => {
      setPremiumMultiplier(roundPremiumMultiplier);
      setPremiumSelecting(false);
    }, delays.reduce((sum, delay) => sum + delay, 0) * .82);
    const settleRound = (win: number, resultMessage: string) => {
      const settlement = settleSlotLossProtection(round.total, win, lossProtection);
      const protectedMessage = settlement.compensation > 0
        ? `${resultMessage} · 连输补偿 +${settlement.compensation}`
        : settlement.next.streak > 0
          ? `${resultMessage} · 连输保护 ${settlement.next.streak}/${SLOT_LOSS_PROTECTION_TRIGGER}`
          : resultMessage;
      setLossProtection(settlement.next);
      setBonus(win);
      if (win + settlement.compensation > 0) changeCredits(win + settlement.compensation);
      setBets(EMPTY_BETS);
      setSpinning(false);
      setTrainRunning(false);
      setGrandSlamFlash(false);
      setMessage(protectedMessage);
      playNovaSound(win > 0 || settlement.compensation > 0 ? "success" : "error");
    };
    const settleOutcome = (resolved: SlotOutcome) => {
      const win = calculateSlotPayout(round.bets, resolved.targets, roundPremiumMultiplier);
      const target = resolved.targets[resolved.targets.length - 1];
      if (!resolved.special && win) setWinnerIndices([target]);
      const landed = PATH[target];
      const symbol = SYMBOLS.find((item) => item.id === landed)!;
      settleRound(win, resolved.special
        ? `${resolved.label}！${win ? `+${win} 积分` : "本轮未押中"}`
        : win ? `${symbol.label} 中奖！+${win} 积分` : `${symbol.label} 未下注，再来一次`);
    };
    const revealTourOutcome = (resolved: SlotOutcome, startPosition: number) => {
      setWinnerIndices([]);
      if (reducedMotion) {
        setActive(resolved.targets[resolved.targets.length - 1]);
        setWinnerIndices(resolved.targets);
        schedule(() => settleOutcome(resolved), 600);
        return;
      }
      let cursor = startPosition;
      let elapsed = 160;
      resolved.targets.forEach((target, targetIndex) => {
        const travelSteps = getSlotRewardSpinSteps(cursor, target);
        for (let travelStep = 1; travelStep <= travelSteps; travelStep += 1) {
          const nextPosition = (cursor + travelStep) % PATH.length;
          elapsed += travelStep > travelSteps - 5 ? 72 : 38;
          schedule(() => {
            setActive(nextPosition);
            if (travelStep % 4 === 0 && travelStep !== travelSteps) playNovaSound("move");
            if (travelStep !== travelSteps) return;
            setWinnerIndices((current) => [...current, target]);
            playNovaSound("success");
            if (targetIndex === resolved.targets.length - 1) settleOutcome(resolved);
          }, elapsed);
        }
        elapsed += 260;
        cursor = target;
      });
    };
    const revealTrainOutcome = (resolved: SlotOutcome, startPosition: number) => {
      setWinnerIndices([]);
      setTrainRunning(true);
      if (reducedMotion) {
        setActive(resolved.targets[resolved.targets.length - 1]);
        setWinnerIndices(resolved.targets);
        schedule(() => settleOutcome(resolved), 600);
        return;
      }
      const [first, ...remaining] = resolved.targets;
      const travelSteps = getSlotRewardSpinSteps(startPosition, first);
      let elapsed = 140;
      for (let travelStep = 1; travelStep <= travelSteps; travelStep += 1) {
        const nextPosition = (startPosition + travelStep) % PATH.length;
        elapsed += travelStep > travelSteps - 5 ? 64 : 36;
        schedule(() => {
          setActive(nextPosition);
          if (travelStep % 4 === 0) playNovaSound("move");
          if (travelStep === travelSteps) setWinnerIndices([first]);
        }, elapsed);
      }
      remaining.forEach((target, index) => {
        elapsed += 190;
        schedule(() => {
          setActive(target);
          setWinnerIndices((current) => [...current, target]);
          playNovaSound("move");
          if (index === remaining.length - 1) settleOutcome(resolved);
        }, elapsed);
      });
    };
    const revealGrandSlam = (resolved: SlotOutcome) => {
      setMessage("大满贯！全盘亮灯…");
      setGrandSlamFlash(true);
      setWinnerIndices(resolved.targets);
      if (reducedMotion) {
        schedule(() => settleOutcome(resolved), 600);
        return;
      }
      schedule(() => {
        setGrandSlamFlash(false);
        setWinnerIndices([]);
      }, 760);
      resolved.targets.forEach((target, targetIndex) => {
        schedule(() => {
          setActive(target);
          setWinnerIndices((current) => [...current, target]);
          playNovaSound("move");
          if (targetIndex === resolved.targets.length - 1) settleOutcome(resolved);
        }, 900 + targetIndex * 105);
      });
    };
    const runTrain = () => {
      setSpecialOutcome(outcome);
      setWinnerIndices([outcome.landing]);
      setTrainRunning(true);
      setMessage("狼灯命中，开火车中…");
      const trainSteps = reducedMotion ? 1 : PATH.length + 8;
      for (let trainStep = 1; trainStep <= trainSteps; trainStep += 1) {
        const trainTimer = window.setTimeout(() => {
          setActive((outcome.landing + trainStep) % PATH.length);
          if (trainStep % 3 === 0) playNovaSound("move");
          if (trainStep !== trainSteps) return;
          setTrainRunning(false);
          const reward = createTrainReward(outcome.landing);
          setSpecialOutcome(reward);
          const rewardStart = (outcome.landing + trainSteps) % PATH.length;
          if (reward.kind === "eaten") {
            setActive(outcome.landing);
            setWinnerIndices([outcome.landing]);
            settleRound(0, "火车被狼吃掉了，本轮奖金归零");
          } else if (reward.kind === "grand-slam") {
            revealGrandSlam(reward);
          } else if (reward.kind === "train") {
            setMessage(`开火车！连续 ${reward.targets.length} 站送灯…`);
            revealTrainOutcome(reward, rewardStart);
          } else {
            setMessage(`${reward.label}！逐个送灯中…`);
            revealTourOutcome(reward, rewardStart);
          }
        }, 420 + trainStep * 68);
        timers.current.push(trainTimer);
      }
    };
    let elapsed = 0;
    delays.forEach((delay, index) => {
      const step = reducedMotion ? steps : index + 1;
      elapsed += delay;
      schedule(() => {
        setActive((active + step) % PATH.length);
        if (step !== steps) {
          if (step % 5 === 0 || steps - step <= 5) playNovaSound("move");
          return;
        }
        if (outcome.kind === "wolf") runTrain();
        else settleOutcome(outcome);
      }, elapsed);
    });
  };
  const guessSize = (choice: "small" | "big") => {
    clearTimers();
    const roll = 1 + Math.floor(Math.random() * 13);
    const result = resolveSlotGuess(choice, roll, bonus);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setGuessing(true);
    setSpecialOutcome(null);
    setMessage(`猜${choice === "small" ? "小" : "大"} · ${bonus} 分`);
    playNovaSound("open");
    if (!reducedMotion) {
      for (let frame = 0; frame < 22; frame++) {
        schedule(() => {
          setLastRoll(1 + (frame * 5) % 13);
          if (frame % 5 === 0) playNovaSound("move");
        }, 58 * frame + frame ** 2 * 1.5);
      }
    }
    schedule(() => {
      setLastRoll(roll);
      setGuessing(false);
      changeCredits(result.delta);
      setBonus(result.bonus);
      setMessage(result.bonus ? `${roll} 点 · 猜中！奖金翻倍` : `${roll} 点 · 本次奖金归零`);
      playNovaSound(result.bonus ? "success" : "error");
    }, reducedMotion ? 200 : 2060);
  };

  return <main className="wolf-slot">
    <section className="slot-cabinet" data-phase={guessing ? "guess" : spinning ? "spin" : bonus ? "win" : "idle"} aria-label="童年老虎机">
      <div className="slot-speaker" aria-hidden="true"><i/><i/><i/></div>
      <header className="slot-displays">
        <div className="slot-display"><small>BONUS-WIN</small><Meter value={bonus}/></div>
        <div className="slot-display slot-credit-display"><small>CREDIT · ×{roomMultiplier} 场</small><Meter value={available}/><button type="button" onClick={scoreDown} disabled={busy}>下分</button></div>
      </header>
      <div className="slot-feature-strip" aria-label="特别奖励"><span>开火车</span><span>大三元</span><span>小三元</span><span>大四喜</span><span>大满贯</span></div>

      <div className={`slot-board ${trainRunning ? "train-running" : ""} ${grandSlamFlash ? "grand-slam-flash" : ""}`}>
        {PATH.map((id, index) => {
          const symbol = id === "wolf" ? { id, mark:"", label:"狼" } : SYMBOLS.find((item) => item.id === id)!;
          const position = cellPosition(index);
          const variant = index === 2 ? "bar-red" : index === 3 ? "bar-black" : index === 4 ? "bar-blue" : id === "wolf" ? index === 21 ? "wolf-left" : "wolf-right" : "";
          return <div key={index} aria-label={symbol.label} className={`slot-cell ${spinning && (active - index + PATH.length) % PATH.length <= 2 ? "trail" : ""} symbol-${id} ${variant} ${active === index ? "active" : ""} ${winnerIndices.includes(index) ? "winner" : ""}`} style={{ "--row": position.row, "--column": position.column } as CSSProperties}>
            {id === "bar" ? <span className="bar-stack"><b>BAR</b><em>{CELL_BADGES[index]}</em><b>BAR</b></span> : <><span>{symbol.mark}</span>{CELL_BADGES[index] && <small>{CELL_BADGES[index]}</small>}</>}
          </div>;
        })}
        <div className="wolf-moon-stage">
          <img src="/assets/games/wolf-slot/wolf-moon.png" alt="满月下长啸的狼"/>
          <b>JP</b>
          <output key={lastRoll} aria-label="猜大小点数">{String(lastRoll ?? 0).padStart(2, "0")}</output>
          {bonus > 0 && !specialOutcome && <div className="slot-prize" key={bonus}>{guessing ? "猜大小" : "奖金"} <strong>{bonus}</strong></div>}
          {specialOutcome && <div className={`slot-special-banner special-${specialOutcome.kind}`}><strong>{specialOutcome.label}</strong><small>{specialOutcome.detail}</small></div>}
        </div>
      </div>

      <div className="slot-controls">
        <RepeatButton className="all-button" onPress={addAll} disabled={busy || bonus > 0}>ALL<small>+{wagerUnit}</small></RepeatButton>
        {bonus > 0 ? <>
          <RepeatButton className="arrow-button" aria-label="转入奖金一分" disabled={busy || available === 0} onPress={() => adjustBonus(1)}>◀<small>加奖</small></RepeatButton>
          <RepeatButton className="arrow-button" aria-label="收回奖金一分" disabled={busy} onPress={() => adjustBonus(-1)}>▶<small>收回</small></RepeatButton>
        </> : <>
          <button className="arrow-button" type="button" disabled={busy} aria-label="减少单注" onClick={() => changeBetUnit(-1)}>◀<small>押 {wagerUnit}</small></button>
          <button className="arrow-button" type="button" disabled={busy} aria-label="增加单注" onClick={() => changeBetUnit(1)}>▶<small>押 {wagerUnit}</small></button>
        </>}
        <button className="range-button" type="button" onClick={() => guessSize("small")} disabled={busy || !bonus}>1-6<small>小</small></button>
        <button className="range-button" type="button" onClick={() => guessSize("big")} disabled={busy || !bonus}>8-13<small>大</small></button>
        <button className="go-button" type="button" onClick={spin} disabled={busy}>GO<small>{bonus ? "收分" : showingLast ? `复投 ${lastBetTotal}` : "开始"}</small></button>
      </div>

      <div className="slot-bet-panel">
        <div className="slot-paytable">
          <strong>{SLOT_MULTIPLIERS.bar}</strong>
          <div className={`slot-premium-display ${premiumSelecting ? "selecting" : ""}`} aria-label={premiumSelecting ? "倍率抽选中" : premiumMultiplier ? `本轮倍率 ${premiumMultiplier}` : "随机倍率 20、30、40"}>
            {[20,30,40].map((multiplier) => <span key={multiplier} className={!premiumSelecting && premiumMultiplier === multiplier ? "selected" : ""}>{multiplier}</span>)}
          </div>
          <span>{SLOT_MULTIPLIERS.melon}</span>
          <span>{SLOT_MULTIPLIERS.plum}</span>
          <span>{SLOT_MULTIPLIERS.orange}</span>
          <strong>{SLOT_MULTIPLIERS.apple}</strong>
        </div>
        <div className={`slot-bet-values ${showingLast && !busy && !bonus ? "previous" : ""}`}>{SYMBOLS.map(({ id }) =>
          <output key={id} style={{ "--digits": String(shownBets[id]).length } as CSSProperties} data-hit={winnerIndices.some((index) => PATH[index] === id) && shownBets[id] > 0}>{String(shownBets[id]).padStart(2, "0")}</output>
        )}</div>
        <div className="slot-bet-buttons">{SYMBOLS.map(({ id, label, mark }) =>
          <RepeatButton key={id} disabled={busy || bonus > 0} aria-label={`${label}下注 ${wagerUnit} 分`} className={`symbol-${id}`} onPress={() => addBet(id)}><span>{mark}</span></RepeatButton>
        )}</div>
      </div>
      <p className="slot-message" role="status">{message}<span>{bonus ? "GO 收分" : spinning ? `本局 ${lastBetTotal}` : showingLast ? `上局 ${lastBetTotal}` : `已押 ${totalBet}`}</span></p>
      {!entered && <div className="slot-score-desk" role="dialog" aria-label="老虎机上分">
        <div className="slot-score-card">
          <span className="score-card-kicker">WOLF MOON · CREDIT</span>
          <h2>选择上分</h2>
          <div className="score-balances"><span>大厅金币<strong>{coins}</strong></span><span>机内积分<strong>{credits}</strong></span></div>
          <div className="score-stepper"><button type="button" aria-label="减少上分" onClick={() => setTransferAmount((value) => Math.max(10, value - 10))}>−</button><output>{transferAmount}</output><button type="button" aria-label="增加上分" onClick={() => setTransferAmount((value) => value + 10)}>＋</button></div>
          <div className="score-presets"><button type="button" onClick={() => setTransferAmount(50)}>50</button><button type="button" onClick={() => setTransferAmount(100)}>100</button><button type="button" onClick={() => setTransferAmount(200)}>200</button><button type="button" onClick={() => setTransferAmount(coins)}>全部</button></div>
          <div className="score-room"><span>选择积分倍率</span><div>{[1,2,5,10].map((multiplier) => <button type="button" key={multiplier} aria-pressed={selectedMultiplier === multiplier} onClick={() => setSelectedMultiplier(multiplier)}>×{multiplier}</button>)}</div><small>下注与中奖同步放大</small></div>
          <button className="score-enter" type="button" onClick={scoreUp} disabled={transferAmount <= 0}>上分并进入</button>
          {credits > 0 && <button className="score-continue" type="button" onClick={continueGame}>继续机内积分 {credits}</button>}
          <p>游戏只使用机内积分 · 下分后退回大厅金币</p>
        </div>
      </div>}
    </section>
  </main>;
}
