(() => {
  const storageKey = "nightOfHowlsRooms";
  const nightStages = [
    { phase: "night-wolves", role: "Lobo" },
    { phase: "night-doctor", role: "Medico" },
    { phase: "night-seer", role: "Vidente" },
    { phase: "night-witch", role: "Hechicera" }
  ];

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
    room.phase = "night-intro";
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
    room.phase = "lobby";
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
    room.dawnSummaryEndsAt = null;
    room.discussionEndsAt = null;
    room.voteEndsAt = null;
    return true;
  }

  function beginNightActions(room, startAtIndex) {
    for (let index = startAtIndex; index < nightStages.length; index++) {
      const stage = nightStages[index];
      if (playersWithRole(room, stage.role).length) {
        room.phase = stage.phase;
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
    room.phase = "dawn-intro";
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
    return {
      allVoted: wolves.length > 0 && wolves.every((wolf) => Boolean(votes[wolf.id])),
      majorityTargetId: majority ? majority[0] : null
    };
  }

  function resolveWolfVotes(room) {
    const result = wolfConsensus(room);
    if (!result.majorityTargetId) return false;
    room.nightActions.attackTargetId = result.majorityTargetId;
    beginNightActions(room, 1);
    return true;
  }

  function beginDiscussion(room) {
    if (room.pendingHunterQueue && room.pendingHunterQueue.length) {
      room.afterHunterPhase = "discussion";
      room.phase = "hunter";
      return;
    }
    const winner = getWinner(room);
    if (winner) {
      room.winner = winner;
      room.phase = "game-over";
      return;
    }
    room.phase = "discussion";
    room.discussionEndsAt = Date.now() + Math.max(1, Number(room.debateMinutes) || 1) * 60000;
  }

  function beginVoting(room) {
    room.phase = "voting";
    room.voteEndsAt = Date.now() + Math.max(1, Number(room.voteMinutes) || 1) * 60000;
    room.dayVotes = {};
  }

  function resolveDayVotes(room) {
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

    room.phase = "vote-result";
    room.phaseEndsAt = Date.now() + 4500;
    room.afterHunterPhase = "waiting-next-night";
  }

  function continueAfterHunter(room) {
    if (room.pendingHunterQueue && room.pendingHunterQueue.length) {
      room.phase = "hunter";
      return;
    }
    const winner = getWinner(room);
    if (winner) {
      room.winner = winner;
      room.phase = "game-over";
      return;
    }
    if (room.afterHunterPhase === "discussion") {
      beginDiscussion(room);
    } else {
      room.phase = "waiting-next-night";
      room.readyPlayerIds = [];
    }
  }

  function completeHunterTurn(room, hunterId, targetId) {
    if (room.phase !== "hunter" || room.pendingHunterQueue[0] !== hunterId) return false;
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
    if (room.phase !== "hunter" || room.pendingHunterQueue[0] !== hunterId) return false;
    room.pendingHunterQueue.shift();
    continueAfterHunter(room);
    return true;
  }

  function finishDawnSummary(room) {
    if (room.pendingHunterQueue && room.pendingHunterQueue.length) {
      room.afterHunterPhase = "discussion";
      room.phase = "hunter";
      return;
    }
    beginDiscussion(room);
  }

  function finishVoteResult(room) {
    if (room.pendingHunterQueue && room.pendingHunterQueue.length) {
      room.afterHunterPhase = "waiting-next-night";
      room.phase = "hunter";
      return;
    }
    const winner = getWinner(room);
    if (winner) {
      room.winner = winner;
      room.phase = "game-over";
      return;
    }
    room.phase = "waiting-next-night";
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
