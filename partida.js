(() => {
  const storageKey = "nightOfHowlsRooms";
  const nightStages = [
    { phase: "night-wolves", role: "Lobo" },
    { phase: "night-doctor", role: "Medico" },
    { phase: "night-seer", role: "Vidente" },
    { phase: "night-witch", role: "Hechicera" }
  ];
  const botTurnDurationMs = 5000;

  function setPhase(room, phase) {
    room.phase = phase;
    room.phaseStartedAt = Date.now();
  }

  function turnWaitRemaining(room) {
    const roleByPhase = {
      "night-wolves": "Lobo",
      "night-doctor": "Medico",
      "night-seer": "Vidente",
      "night-witch": "Hechicera"
    };
    const botIsActing = room.phase === "hunter"
      ? Boolean(room.pendingHunterQueue &&
        getPlayer(room, room.pendingHunterQueue[0])?.bot)
      : room.phase === "voting"
        ? alivePlayers(room).some((player) => player.bot)
        : Boolean(roleByPhase[room.phase] &&
          playersWithRole(room, roleByPhase[room.phase]).some((player) => player.bot));
    if (!botIsActing) return 0;
    const startedAt = Number(room.phaseStartedAt);
    if (!Number.isFinite(startedAt) || startedAt <= 0) return 0;
    return Math.max(0, startedAt + botTurnDurationMs - Date.now());
  }

  function isTurnReady(room) {
    return turnWaitRemaining(room) === 0;
  }

  function readRooms() {
    return JSON.parse(localStorage.getItem(storageKey) || "{}");
  }

  function readRoom(code) {
    return readRooms()[code] || null;
  }

  function saveRoom(code, room) {
    const rooms = readRooms();
    rooms[code] = room;
    localStorage.setItem(storageKey, JSON.stringify(rooms));
  }

  function updateRoom(code, update) {
    const rooms = readRooms();
    const room = rooms[code];
    if (!room) return null;
    if (update(room) === false) return room;
    rooms[code] = room;
    localStorage.setItem(storageKey, JSON.stringify(rooms));
    return room;
  }

  function isAlive(player) {
    return player.alive !== false;
  }

  function alivePlayers(room) {
    return room.players.filter(isAlive);
  }

  function getPlayer(room, playerId) {
    return room.players.find((player) => player.id === playerId) || null;
  }

  function recordElimination(room, playerId) {
    if (!playerId) return;
    room.eliminatedPlayerIds = room.eliminatedPlayerIds || [];
    if (!room.eliminatedPlayerIds.includes(playerId)) {
      room.eliminatedPlayerIds.push(playerId);
    }
  }

  function playersWithRole(room, role) {
    return alivePlayers(room).filter((player) => player.role === role);
  }

  function validTargets(room, role, player) {
    return alivePlayers(room).filter((candidate) => {
      if (role === "Lobo" && candidate.role === "Lobo") return false;
      if ((role === "Vidente" || role === "Hechicera" || role === "Cazador") &&
          candidate.id === player.id) return false;
      if (role === "Medico" &&
          candidate.id === room.doctorLastTargetId &&
          Number(room.doctorLastTargetNight) === Number(room.nightNumber) - 1) return false;
      return true;
    });
  }

  function getWinner(room) {
    const living = alivePlayers(room);
    const wolfCount = living.filter((player) => player.role === "Lobo").length;
    if (wolfCount === 0) return "Pueblo";
    const otherCount = living.length - wolfCount;
    return otherCount <= Math.max(1, wolfCount - 1) ? "Lobos" : null;
  }

  function beginNight(room, firstNight) {
    const now = Date.now();
    if (firstNight) {
      room.lastRoundEliminatedIds = [];
      room.eliminatedPlayerIds = [];
      room.lastDayEliminatedId = null;
      room.hasDayVoteResult = false;
    } else {
      const previousEliminations = [
        room.nightActions && room.nightActions.eliminatedPlayerId,
        room.dayEliminatedId,
        ...(room.nightActions && room.nightActions.hunterEliminations || [])
      ].filter(Boolean);
      room.lastRoundEliminatedIds = [...new Set(previousEliminations)];
      room.eliminatedPlayerIds = [
        ...new Set([...(room.eliminatedPlayerIds || []), ...previousEliminations])
      ];
    }
    room.nightNumber = firstNight
      ? 1
      : Math.max(1, Number(room.nightNumber) || 1) + 1;
    setPhase(room, "night-intro");
    room.nightStartedAt = now;
    room.phaseEndsAt = now + 3400;
    room.nightActions = {
      wolfVotes: {},
      attackTargetId: null,
      doctorTargetId: null,
      seerTargetId: null,
      seerResults: {},
      mutedPlayerId: null,
      eliminatedPlayerId: null,
      savedPlayerId: null,
      hunterEliminations: []
    };
    room.dayVotes = {};
    room.dayEliminatedId = null;
    room.pendingHunterQueue = [];
    room.readyPlayerIds = [];
  }

  function resetForReplay(room) {
    if (room.phase !== "game-over") return false;
    room.players.forEach((player) => {
      player.ready = Boolean(player.bot);
      delete player.role;
      delete player.roleSeen;
      delete player.alive;
    });
    room.gameStarted = false;
    room.rolesAssigned = false;
    setPhase(room, "lobby");
    room.winner = null;
    room.nightNumber = 0;
    room.nightActions = null;
    room.dayVotes = {};
    room.dayEliminatedId = null;
    room.lastDayEliminatedId = null;
    room.hasDayVoteResult = false;
    room.readyPlayerIds = [];
    room.pendingHunterQueue = [];
    room.lastRoundEliminatedIds = [];
    room.eliminatedPlayerIds = [];
    room.afterHunterPhase = null;
    room.doctorLastTargetId = null;
    room.doctorLastTargetNight = null;
    room.nightStartedAt = null;
    room.phaseEndsAt = null;
    room.phaseStartedAt = null;
    room.dawnSummaryEndsAt = null;
    room.discussionEndsAt = null;
    room.voteEndsAt = null;
    return true;
  }

  function beginNightActions(room, startAtIndex) {
    for (let index = startAtIndex; index < nightStages.length; index++) {
      const stage = nightStages[index];
      if (playersWithRole(room, stage.role).length) {
        setPhase(room, stage.phase);
        return;
      }
    }
    finishNight(room);
  }

  function finishNight(room) {
    const actions = room.nightActions;
    const target = getPlayer(room, actions.attackTargetId);
    actions.eliminatedPlayerId = null;
    actions.savedPlayerId = null;

    if (target && isAlive(target)) {
      if (actions.doctorTargetId === target.id) {
        actions.savedPlayerId = target.id;
      } else {
        target.alive = false;
        actions.eliminatedPlayerId = target.id;
        recordElimination(room, target.id);
        if (target.role === "Cazador") {
          room.pendingHunterQueue = [target.id];
        }
      }
    }

    const now = Date.now();
    setPhase(room, "dawn-intro");
    room.phaseEndsAt = now + 2500;
    room.dawnSummaryEndsAt = null;
    room.afterHunterPhase = "discussion";
  }

  function wolfConsensus(room) {
    const wolves = playersWithRole(room, "Lobo");
    const votes = room.nightActions.wolfVotes;
    const counts = new Map();
    wolves.forEach((wolf) => {
      if (votes[wolf.id]) {
        counts.set(votes[wolf.id], (counts.get(votes[wolf.id]) || 0) + 1);
      }
    });
    const majority = [...counts.entries()].find(([, count]) => count > wolves.length / 2);
    const highestCount = Math.max(0, ...counts.values());
    const pluralityTargetIds = [...counts.entries()]
      .filter(([, count]) => count === highestCount)
      .map(([targetId]) => targetId);
    return {
      allVoted: wolves.length > 0 && wolves.every((wolf) => Boolean(votes[wolf.id])),
      majorityTargetId: majority ? majority[0] : null,
      pluralityTargetIds
    };
  }

  function resolveWolfVotes(room, allowPlurality) {
    const result = wolfConsensus(room);
    const targetId = result.majorityTargetId ||
      (allowPlurality && result.allVoted && result.pluralityTargetIds.length
        ? result.pluralityTargetIds[Math.floor(Math.random() * result.pluralityTargetIds.length)]
        : null);
    if (!targetId) return false;
    room.nightActions.attackTargetId = targetId;
    beginNightActions(room, 1);
    return true;
  }

  function beginDiscussion(room) {
    if (room.pendingHunterQueue && room.pendingHunterQueue.length) {
      room.afterHunterPhase = "discussion";
      setPhase(room, "hunter");
      return;
    }
    const winner = getWinner(room);
    if (winner) {
      room.winner = winner;
      setPhase(room, "game-over");
      return;
    }
    setPhase(room, "discussion");
    room.discussionEndsAt = Date.now() + Math.max(1, Number(room.debateMinutes) || 1) * 60000;
  }

  function beginVoting(room) {
    setPhase(room, "voting");
    room.voteEndsAt = Date.now() + Math.max(1, Number(room.voteMinutes) || 1) * 60000;
    room.dayVotes = {};
  }

  function resolveDayVotes(room) {
    if (!isTurnReady(room)) return false;
    const living = alivePlayers(room);
    const counts = new Map();
    living.forEach((player) => {
      const targetId = room.dayVotes[player.id];
      if (targetId && living.some((candidate) => candidate.id === targetId)) {
        counts.set(targetId, (counts.get(targetId) || 0) + 1);
      }
    });

    const highest = Math.max(0, ...counts.values());
    const leaders = [...counts.entries()].filter(([, count]) => count === highest);
    room.dayEliminatedId = null;
    room.pendingHunterQueue = [];
    if (highest > 0 && leaders.length === 1) {
      const eliminated = getPlayer(room, leaders[0][0]);
      if (eliminated && isAlive(eliminated)) {
        eliminated.alive = false;
        room.dayEliminatedId = eliminated.id;
        recordElimination(room, eliminated.id);
        if (eliminated.role === "Cazador") {
          room.pendingHunterQueue = [eliminated.id];
        }
      }
    }
    room.lastDayEliminatedId = room.dayEliminatedId;
    room.hasDayVoteResult = true;

    room.afterHunterPhase = "waiting-next-night";
    finishVoteResult(room);
    return true;
  }

  function continueAfterHunter(room) {
    if (room.pendingHunterQueue && room.pendingHunterQueue.length) {
      setPhase(room, "hunter");
      return;
    }
    const winner = getWinner(room);
    if (winner) {
      room.winner = winner;
      setPhase(room, "game-over");
      return;
    }
    if (room.afterHunterPhase === "discussion") {
      beginDiscussion(room);
    } else {
      setPhase(room, "waiting-next-night");
      room.readyPlayerIds = [];
    }
  }

  function completeHunterTurn(room, hunterId, targetId) {
    if (!isTurnReady(room) || room.phase !== "hunter" ||
        room.pendingHunterQueue[0] !== hunterId) return false;
    const target = getPlayer(room, targetId);
    if (!target || !isAlive(target) || target.id === hunterId) return false;
    target.alive = false;
    recordElimination(room, target.id);
    room.nightActions.hunterEliminations.push(target.id);
    room.pendingHunterQueue.shift();
    if (target.role === "Cazador") room.pendingHunterQueue.push(target.id);
    continueAfterHunter(room);
    return true;
  }

  function skipHunterTurn(room, hunterId) {
    if (!isTurnReady(room) || room.phase !== "hunter" ||
        room.pendingHunterQueue[0] !== hunterId) return false;
    room.pendingHunterQueue.shift();
    continueAfterHunter(room);
    return true;
  }

  function finishDawnSummary(room) {
    if (room.pendingHunterQueue && room.pendingHunterQueue.length) {
      room.afterHunterPhase = "discussion";
      setPhase(room, "hunter");
      return;
    }
    beginDiscussion(room);
  }

  function finishVoteResult(room) {
    if (room.pendingHunterQueue && room.pendingHunterQueue.length) {
      room.afterHunterPhase = "waiting-next-night";
      setPhase(room, "hunter");
      return;
    }
    const winner = getWinner(room);
    if (winner) {
      room.winner = winner;
      setPhase(room, "game-over");
      return;
    }
    setPhase(room, "waiting-next-night");
    room.readyPlayerIds = [];
  }

  function allLivingReady(room) {
    const ready = new Set(room.readyPlayerIds || []);
    return alivePlayers(room).every((player) => player.bot || ready.has(player.id));
  }

  window.NightGame = Object.freeze({
    storageKey,
    readRoom,
    saveRoom,
    updateRoom,
    isAlive,
    alivePlayers,
    getPlayer,
    validTargets,
    setPhase,
    turnWaitRemaining,
    isTurnReady,
    playersWithRole,
    getWinner,
    beginNight,
    resetForReplay,
    beginNightActions,
    finishNight,
    wolfConsensus,
    resolveWolfVotes,
    beginDiscussion,
    beginVoting,
    resolveDayVotes,
    completeHunterTurn,
    skipHunterTurn,
    finishDawnSummary,
    finishVoteResult,
    allLivingReady
  });
})();
