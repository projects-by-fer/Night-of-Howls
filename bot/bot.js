(() => {
  function isActionDriver(room, player) {
    const driver = room.players.find((candidate) => !candidate.bot && NightGame.isAlive(candidate)) ||
      room.players.find((candidate) => !candidate.bot);
    return Boolean(player && driver && driver.id === player.id);
  }

  function randomChoice(players) {
    return players[Math.floor(Math.random() * players.length)] || null;
  }

  function runTurnAction(code) {
    let changed = false;
    NightGame.updateRoom(code, (room) => {
      const phase = room.phase;
      const actions = room.nightActions || {};
      if (!NightGame.isTurnReady(room)) return false;

      if (phase === "night-wolves") {
        const wolves = NightGame.playersWithRole(room, "Lobo");
        const bots = wolves.filter((player) => player.bot);
        if (bots.length) {
          const humanVotes = wolves
            .filter((player) => !player.bot && actions.wolfVotes[player.id])
            .map((player) => actions.wolfVotes[player.id]);
          let targetId = null;
          if (humanVotes.length) {
            const counts = new Map();
            humanVotes.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
            targetId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
          } else {
            const existingBotVote = bots.find((player) => actions.wolfVotes[player.id]);
            const eligible = NightGame.validTargets(room, "Lobo", bots[0]);
            targetId = existingBotVote && eligible.some((player) =>
              player.id === actions.wolfVotes[existingBotVote.id])
              ? actions.wolfVotes[existingBotVote.id]
              : randomChoice(eligible)?.id;
          }
          if (targetId) {
            bots.forEach((bot) => {
              if (actions.wolfVotes[bot.id] !== targetId) {
                actions.wolfVotes[bot.id] = targetId;
                changed = true;
              }
            });
          }
        }
        const consensus = NightGame.wolfConsensus(room);
        if (consensus.allVoted && NightGame.resolveWolfVotes(room, bots.length > 0)) {
          changed = true;
        }
        return changed;
      }

      if (phase === "night-doctor" || phase === "night-seer" || phase === "night-witch") {
        const roleByPhase = {
          "night-doctor": "Medico",
          "night-seer": "Vidente",
          "night-witch": "Hechicera"
        };
        const role = roleByPhase[phase];
        const actor = NightGame.playersWithRole(room, role)[0];
        if (!actor || !actor.bot) return false;
        const target = randomChoice(NightGame.validTargets(room, role, actor));
        if (!target) {
          NightGame.beginNightActions(room, phase === "night-doctor" ? 2 : phase === "night-seer" ? 3 : 4);
          changed = true;
          return true;
        }
        if (role === "Medico") {
          actions.doctorTargetId = target.id;
          room.doctorLastTargetId = target.id;
          room.doctorLastTargetNight = room.nightNumber;
          NightGame.beginNightActions(room, 2);
        } else if (role === "Vidente") {
          actions.seerTargetId = target.id;
          actions.seerResults[actor.id] = {
            targetId: target.id,
            isWolf: target.role === "Lobo",
            nightNumber: room.nightNumber,
            revealedAt: Date.now()
          };
          NightGame.beginNightActions(room, 3);
        } else {
          actions.mutedPlayerId = target.id;
          NightGame.beginNightActions(room, 4);
        }
        changed = true;
        return true;
      }

      if (phase === "hunter" && room.pendingHunterQueue && room.pendingHunterQueue.length) {
        const hunter = NightGame.getPlayer(room, room.pendingHunterQueue[0]);
        if (!hunter || !hunter.bot) return false;
        const target = randomChoice(NightGame.validTargets(room, "Cazador", hunter));
        changed = target
          ? NightGame.completeHunterTurn(room, hunter.id, target.id)
          : NightGame.skipHunterTurn(room, hunter.id);
      }
      return changed;
    });
    return changed;
  }

  function runDayActions(code) {
    let changed = false;
    NightGame.updateRoom(code, (room) => {
      if (room.phase !== "voting" || !NightGame.isTurnReady(room)) return false;
      const eligible = NightGame.alivePlayers(room);
      eligible.filter((player) => player.bot && !room.dayVotes[player.id]).forEach((bot) => {
        const target = randomChoice(eligible.filter((candidate) => candidate.id !== bot.id));
        if (target) {
          room.dayVotes[bot.id] = target.id;
          changed = true;
        }
      });
      const humansVoted = eligible
        .filter((player) => !player.bot)
        .every((player) => Boolean(room.dayVotes[player.id]));
      const botsVoted = eligible
        .filter((player) => player.bot)
        .every((bot) => Boolean(room.dayVotes[bot.id]) ||
          !eligible.some((candidate) => candidate.id !== bot.id));
      if (humansVoted && botsVoted) {
        NightGame.resolveDayVotes(room);
        changed = true;
      }
      return changed;
    });
    return changed;
  }

  window.NightBots = Object.freeze({ isActionDriver, runTurnAction, runDayActions });
})();
