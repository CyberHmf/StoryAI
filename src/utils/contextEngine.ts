import {
  Character,
  ChatSession,
  ContextTokenBreakdown,
  GaugeThreshold,
  Persona,
  StoryGauge,
  WorldBook,
} from '../types';

export interface TriggeredGaugeEvent {
  gaugeId: string;
  gaugeLabel: string;
  threshold: GaugeThreshold;
  value: number;
}

/**
 * Évalue les paliers de jauges et détecte les nouveaux événements venant d'être franchis.
 */
export function evaluateGaugeThresholds(gauges: StoryGauge[]): {
  updatedGauges: StoryGauge[];
  newlyTriggered: TriggeredGaugeEvent[];
} {
  const newlyTriggered: TriggeredGaugeEvent[] = [];

  const updatedGauges = gauges.map((g) => {
    if (!g.thresholds || g.thresholds.length === 0) return g;
    const nextThresholds = g.thresholds.map((th) => {
      const isMet =
        th.direction === 'above' ? g.value >= th.atValue : g.value <= th.atValue;
      if (isMet && !th.triggered) {
        newlyTriggered.push({
          gaugeId: g.id,
          gaugeLabel: g.label,
          threshold: th,
          value: g.value,
        });
        return { ...th, triggered: true };
      }
      if (!isMet && th.triggered) {
        return { ...th, triggered: false };
      }
      return th;
    });
    return { ...g, thresholds: nextThresholds };
  });

  return { updatedGauges, newlyTriggered };
}

/**
 * Estime le nombre de tokens pour un texte en français (~3.7 caractères / token).
 */
export const estimateTokens = (text: string): number => {
  if (!text) return 0;
  return Math.ceil(text.length / 3.7);
};

/**
 * Remplace les variables {{char}} et {{user}} dans les fiches et dialogues.
 */
export const formatRoleplayPlaceholders = (
  text: string,
  charName: string,
  userName: string
): string => {
  if (!text) return '';
  return text
    .replace(/\{\{char\}\}/gi, charName)
    .replace(/<CHARACTER>/gi, charName)
    .replace(/\{\{user\}\}/gi, userName)
    .replace(/<USER>/gi, userName);
};

/**
 * Supprime les préfixes répétitifs de locuteur ajoutés par le modèle (ex: "[Clara Sinclair] : [Clara Sinclair] : ...").
 */
export const stripLeadingSpeakerPrefixes = (
  text: string,
  knownNames: string[] = []
): string => {
  if (!text) return '';
  let cleaned = text.trimStart();
  const escapedNames = knownNames
    .map((n) => n.trim())
    .filter((n) => n.length >= 2)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const plainNameRegex =
    escapedNames.length > 0
      ? new RegExp(`^(?:${escapedNames.join('|')})\\s*:\\s*`, 'i')
      : null;

  for (let i = 0; i < 8; i++) {
    const nextBracket = cleaned.replace(/^\[[^\]\n]{1,60}\]\s*:\s*/, '');
    if (nextBracket !== cleaned) {
      cleaned = nextBracket.trimStart();
      continue;
    }
    if (plainNameRegex) {
      const nextPlain = cleaned.replace(plainNameRegex, '');
      if (nextPlain !== cleaned) {
        cleaned = nextPlain.trimStart();
        continue;
      }
    }
    break;
  }
  return cleaned;
};

/**
 * Construit le contexte strictement optimisé pour éviter toute explosion de tokens.
 * N'injecte QUE les données pertinentes au moment exact (AuraAI / SillyTavern style).
 */
export function buildOptimizedContext(params: {
  chat: ChatSession;
  respondingChar: Character;
  groupChars: Character[];
  persona: Persona;
  worlds: WorldBook[];
  activeSecretRoomCharId?: string | null;
}): {
  systemInstruction: string;
  apiMessages: { role: 'user' | 'assistant'; content: string }[];
  breakdown: ContextTokenBreakdown;
} {
  const { chat, respondingChar, groupChars, persona, worlds, activeSecretRoomCharId } = params;
  const rules = chat.responseRules;
  const userName = persona?.name || 'Voyageur';

  const isNarratorTurn = respondingChar.id === '__narrator__';
  const activeSecretRoom =
    chat.type === 'group' && activeSecretRoomCharId
      ? chat.secretRooms?.[activeSecretRoomCharId] || null
      : null;
  const inSecretRoom = Boolean(activeSecretRoomCharId && chat.type === 'group');
  const activeRoomMessages = inSecretRoom
    ? activeSecretRoom?.messages || []
    : chat.messages;

  // 1. Bloc Personnage(s) ou Narrateur / Scénariste
  let charBlock = '';
  if (isNarratorTurn) {
    charBlock = `[Rôle incarné : ${respondingChar.name} — Narrateur & Scénariste omniscient]\n`;
    charBlock += `${
      chat.narrator?.directives?.trim() ||
      'Tu es le Narrateur et Scénariste de cette histoire. Décris le décor, les évolutions d’ambiance, les rebondissements, les réactions des figurants ou PNJ secondaires, et prépare l’intervention du prochain personnage sans jamais parler à la place du joueur.'
    }\n`;
    if (inSecretRoom && activeSecretRoomCharId) {
      const secretPartner = groupChars.find((c) => c.id === activeSecretRoomCharId);
      charBlock += `\n[Lieu actuel : Aparté privé (Secret Room) entre ${userName} et ${
        secretPartner?.name || 'ce personnage'
      } uniquement. Aucun autre personnage principal n’est présent ni ne peut entendre.]`;
    } else if (groupChars.length > 0) {
      charBlock += `\n[Personnages principaux présents dans la scène]\n`;
      charBlock += groupChars
        .map((o) => `- ${o.name} : ${o.shortDescription}`)
        .join('\n');
    }
  } else {
    charBlock = `[Personnage principal incarné : ${respondingChar.name}]\n`;
    if (respondingChar.visualTraits?.trim()) {
      charBlock += `Apparence physique : ${respondingChar.visualTraits.trim()}\n`;
    }
    charBlock += formatRoleplayPlaceholders(respondingChar.personality, respondingChar.name, userName);

    if (inSecretRoom) {
      charBlock += `\n\n[Aparté privé (Secret Room) — Confidentiel]\nTu es actuellement seul(e) en aparté privé avec ${userName}, hors de vue et hors de portée d’écoute des autres personnages du salon principal. Parle librement et intimement sans mentionner d’autres personnages comme s’ils écoutaient la conversation.`;
    } else if (chat.type === 'group' && groupChars.length > 1) {
      const others = groupChars.filter((c) => c.id !== respondingChar.id);
      if (others.length > 0) {
        charBlock += `\n\n[Autres personnages présents dans la scène]\n`;
        charBlock += others
          .map((o) => `- ${o.name} : ${o.shortDescription}`)
          .join('\n');
      }
    }

    // Injection conditionnelle des exemples de dialogue (uniquement au début ou si activé et budget maîtrisé)
    const rawExamples = chat.exampleDialoguesOverride ?? respondingChar.exampleDialogues;
    if (rules.includeExamples && rawExamples && activeRoomMessages.length <= 10) {
      charBlock += `\n\n[Exemples de ton et de dialogue]\n${formatRoleplayPlaceholders(
        rawExamples,
        respondingChar.name,
        userName
      )}`;
    }
  }

  // 2. Bloc Persona & Arc narratif du joueur
  let personaBlock = '';
  if (persona) {
    const pParts: string[] = [`[Interlocuteur / Persona du joueur : ${persona.name}]`];
    const phys = persona.physicalDescription?.trim() || persona.description?.trim();
    if (phys) pParts.push(`Apparence physique : ${phys}`);
    if (persona.personalityTraits?.trim()) {
      pParts.push(`Personnalité : ${persona.personalityTraits.trim()}`);
    }
    if (persona.personalHistory?.trim()) {
      pParts.push(`Histoire personnelle : ${persona.personalHistory.trim()}`);
    }
    const startPos = persona.startPosition?.trim() || persona.scenario?.trim();
    if (startPos) pParts.push(`Position de départ : ${startPos}`);
    if (persona.endPosition?.trim()) {
      pParts.push(`Position finale visée / Objectif : ${persona.endPosition.trim()}`);
    }
    personaBlock = pParts.join('\n');
  }

  // 3. Bloc Mémoire Statique + Base Narrative Stricte + Secret Rooms + Jauges narratives
  let memoryBlock = '';
  if (chat.narrativeBase.trim()) {
    memoryBlock += `[Base narrative stricte — Règles immuables du récit]\n${chat.narrativeBase.trim()}\n\n`;
  }
  if (chat.memorySummary.trim()) {
    memoryBlock += `[${
      inSecretRoom
        ? 'Mémoire du salon principal (contexte public de l’histoire)'
        : 'Mémoire statique à moyen terme — Faits acquis à respecter'
    }]\n${chat.memorySummary.trim()}`;
  }

  if (inSecretRoom) {
    const secretMem = activeSecretRoom?.memorySummary?.trim();
    if (secretMem) {
      memoryBlock += `\n\n[Mémoire privée de cet aparté (Secret Room) — Confidentiel entre ${userName} et ce personnage]\n${secretMem}`;
    }
  } else if (chat.type === 'group' && chat.secretRooms) {
    if (isNarratorTurn) {
      // Le Narrateur ne reçoit QUE les Secret Rooms explicitement marquées 'narrator'
      const sharedSecrets = Object.values(chat.secretRooms)
        .filter((room) => room.visibility === 'narrator')
        .map((room) => {
          const partner = groupChars.find((c) => c.id === room.characterId);
          const summaryText =
            room.memorySummary?.trim() ||
            room.messages
              .slice(-2)
              .map((m) => `${m.senderName}: ${stripLeadingSpeakerPrefixes(m.content, [m.senderName]).slice(0, 120)}`)
              .join(' / ');
          if (!summaryText) return '';
          return `- Aparté secret avec ${partner?.name || 'Personnage'} : ${summaryText}`;
        })
        .filter(Boolean);

      if (sharedSecrets.length > 0) {
        memoryBlock += `\n\n[Secrets d’apartés connus UNIQUEMENT de toi (Narrateur) — Les autres personnages ignorent ces faits : utilise-les uniquement pour la tension dramatique ou des indices subtils sans briser la confidentialité]\n${sharedSecrets.join(
          '\n'
        )}`;
      }
    } else {
      // En scène principale, un personnage se souvient de SA propre Secret Room (jamais de celles des autres !)
      const ownSecret = chat.secretRooms[respondingChar.id];
      const ownMem = ownSecret?.memorySummary?.trim();
      const ownSummary =
        ownMem ||
        (ownSecret && ownSecret.messages.length > 0
          ? ownSecret.messages
              .slice(-2)
              .map((m) => `${m.senderName}: ${stripLeadingSpeakerPrefixes(m.content, [m.senderName]).slice(0, 110)}`)
              .join(' / ')
          : '');
      if (ownSummary) {
        memoryBlock += `\n\n[Tes souvenirs privés issus de votre aparté secret avec ${userName} — Les autres personnages présents l’ignorent totalement : reste discret(e) sauf si tu choisis d’en jouer]\n${ownSummary}`;
      }
    }
  }

  if (chat.gauges && chat.gauges.length > 0) {
    const gaugeLine = chat.gauges
      .map((g) => `${g.label}: ${Math.round(g.value)}/100`)
      .join(' · ');
    memoryBlock += `\n\n[Jauges narratives actuelles (adapte subtilement ton comportement à ces niveaux) : ${gaugeLine}]`;

    const activeThresholds: string[] = [];
    for (const g of chat.gauges) {
      for (const th of g.thresholds || []) {
        const isActive =
          th.direction === 'above' ? g.value >= th.atValue : g.value <= th.atValue;
        if (isActive && th.directive.trim()) {
          const op = th.direction === 'above' ? '≥' : '≤';
          activeThresholds.push(`- (${g.label} ${op} ${th.atValue}%) : ${th.directive.trim()}`);
        }
      }
    }
    if (activeThresholds.length > 0) {
      memoryBlock += `\n\n[Seuils & Événements de jauges déclenchés — à respecter impérativement]\n${activeThresholds.join('\n')}`;
    }
  }

  // Injection ultra-concise de la fiche d'état en direct (lieu, humeur, affinité, objets, secrets propres)
  if (chat.characterStates) {
    if (isNarratorTurn) {
      const stateLines = groupChars
        .map((c) => {
          const st = chat.characterStates?.[c.id];
          if (!st) return '';
          const parts: string[] = [];
          if (st.currentMood) parts.push(`humeur: ${st.currentMood}`);
          if (st.location) parts.push(`lieu: ${st.location}`);
          if (st.inventory.length > 0) parts.push(`objets: ${st.inventory.slice(0, 4).join(', ')}`);
          return parts.length > 0 ? `- ${c.name} (${parts.join(' · ')})` : '';
        })
        .filter(Boolean);
      if (stateLines.length > 0) {
        memoryBlock += `\n\n[État actuel des personnages]\n${stateLines.join('\n')}`;
      }
    } else {
      const ownState = chat.characterStates[respondingChar.id];
      if (ownState) {
        const lines: string[] = [];
        if (ownState.currentMood) lines.push(`Humeur actuelle : ${ownState.currentMood}`);
        if (ownState.location) lines.push(`Position / Lieu actuel : ${ownState.location}`);
        if (ownState.attitudeTowardUser) {
          lines.push(
            `Ressenti envers ${userName} (${ownState.affinityScore > 0 ? '+' : ''}${Math.round(
              ownState.affinityScore
            )}) : ${ownState.attitudeTowardUser}`
          );
        }
        if (ownState.inventory.length > 0) {
          lines.push(`Objets / Indices en ta possession : ${ownState.inventory.slice(0, 6).join(', ')}`);
        }
        if (ownState.discoveredSecrets.length > 0) {
          lines.push(
            `Faits & secrets connus de toi : ${ownState.discoveredSecrets.slice(0, 5).join(' ; ')}`
          );
        }
        if (lines.length > 0) {
          memoryBlock += `\n\n[Ton état en direct]\n${lines.join('\n')}`;
        }
      }
    }
  }

  if (chat.relationshipLinks && chat.relationshipLinks.length > 0) {
    const resolveActorName = (id: string) =>
      id === '__user__' ? userName : groupChars.find((c) => c.id === id)?.name || '';
    const relevantEdges = chat.relationshipLinks
      .filter((edge) => {
        if (isNarratorTurn) return edge.sentiment !== 'secret';
        return (
          edge.fromId === respondingChar.id ||
          edge.toId === respondingChar.id
        );
      })
      .slice(0, 5)
      .map((edge) => {
        const a = resolveActorName(edge.fromId);
        const b = resolveActorName(edge.toId);
        if (!a || !b || !edge.label) return '';
        return `- ${a} ↔ ${b} : ${edge.label}`;
      })
      .filter(Boolean);
    if (relevantEdges.length > 0) {
      memoryBlock += `\n\n[Dynamiques relationnelles actives]\n${relevantEdges.join('\n')}`;
    }
  }

  // 4. Lorebooks dynamiques — filtrés par minMessages + mots-clés dans scanDepth
  const activeWorlds = worlds.filter((w) => chat.worldIds.includes(w.id));
  const totalMsgCount = inSecretRoom
    ? chat.messages.length + activeRoomMessages.length
    : chat.messages.length;
  const triggeredEntries: { title: string; content: string }[] = [];

  for (const world of activeWorlds) {
    for (const entry of world.entries) {
      // Vérifie le seuil minimum de messages avant déclenchement
      if (totalMsgCount < (entry.minMessages || 0)) continue;

      if (entry.constant) {
        triggeredEntries.push({
          title: `${world.name} · ${entry.title || 'Règle constante'}`,
          content: entry.content,
        });
        continue;
      }

      const depth = Math.max(1, entry.scanDepth || 3);
      const recentWindowText = activeRoomMessages
        .slice(-depth)
        .map((m) => m.content)
        .join(' ')
        .toLowerCase();

      const matched = entry.keys.some(
        (k) => k.trim() && recentWindowText.includes(k.trim().toLowerCase())
      );

      if (matched) {
        triggeredEntries.push({
          title: `${world.name} · ${entry.title || entry.keys[0]}`,
          content: entry.content,
        });
      }
    }
  }

  let loreBlock = '';
  if (triggeredEntries.length > 0) {
    loreBlock =
      `[Lorebooks & Contexte du Monde activés]\n` +
      triggeredEntries.map((e) => `- (${e.title}) ${e.content}`).join('\n');
  }

  // 5. Règles de style de réponse
  const lengthMap = {
    courte: 'Réponses concises et percutantes (1 à 2 paragraphes max, ~80-140 mots).',
    equilibree: 'Réponses équilibrées et vivantes (2 à 3 paragraphes, ~150-240 mots).',
    detaillee: 'Réponses littéraires riches et immersives (3 à 5 paragraphes détaillés).',
  };
  const styleMap = {
    roleplay:
      'Format Roleplay classique : actions et pensées entre astérisques (*action*), paroles entre guillemets ("dialogue").',
    roman:
      'Format Roman immersif à la 3e personne, prose soignée avec dialogues intégrés.',
    dialogue_direct:
      'Format Conversation directe et naturelle à la 1re personne, axé sur le dialogue.',
  };

  let rulesBlock = `[Directives strictes de réponse]\n`;
  rulesBlock += `- Langue obligatoire : ${rules.language || 'Français'}.\n`;
  rulesBlock += `- Longueur : ${lengthMap[rules.length]}\n`;
  rulesBlock += `- Style : ${styleMap[rules.style]}\n`;
  rulesBlock += `- Incarne uniquement ${respondingChar.name}. Ne parle jamais à la place de ${userName} ni des autres personnages.\n`;
  rulesBlock += `- N’écris JAMAIS ton nom ni de préfixe entre crochets (ex. [${respondingChar.name}] :) au début de ta réponse ; commence directement par l’action ou le dialogue.\n`;
  if (rules.customRules.trim()) {
    rulesBlock += `- Règles spécifiques : ${rules.customRules.trim()}\n`;
  }

  const systemParts = [charBlock, personaBlock, memoryBlock, loreBlock, rulesBlock].filter(
    (s) => s.trim().length > 0
  );
  const systemInstruction = systemParts.join('\n\n');

  // 6. Fenêtre glissante stricte des messages récents du salon actif (principal ou Secret Room)
  const windowSize = Math.max(4, Math.min(30, rules.contextWindowMessages || 12));
  const recentMessages = activeRoomMessages.slice(-windowSize);
  const knownSpeakerNames = [
    userName,
    respondingChar.name,
    ...groupChars.map((c) => c.name),
    chat.narrator?.name || 'Narrateur · Scénariste',
  ];

  const rawApiMessages = recentMessages.map((m) => {
    const cleanContent = stripLeadingSpeakerPrefixes(m.content, [
      m.senderName,
      ...knownSpeakerNames,
    ]);
    return {
      role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content:
        (!inSecretRoom && chat.type === 'group') || isNarratorTurn
          ? `[${m.senderName}] : ${cleanContent}`
          : cleanContent,
    };
  });

  // Normaliser l'alternance (certains backends OpenAI/NanoGPT rejettent les tours consécutifs ou finissant sur assistant)
  const apiMessages: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const msg of rawApiMessages) {
    const prev = apiMessages[apiMessages.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = `${prev.content}\n\n${msg.content}`;
    } else {
      apiMessages.push({ ...msg });
    }
  }

  if (apiMessages.length === 0 || apiMessages[apiMessages.length - 1].role !== 'user') {
    apiMessages.push({
      role: 'user',
      content: isNarratorTurn
        ? `[Direction de scène pour ${respondingChar.name}] : Interviens maintenant comme Narrateur & Scénariste pour décrire l'évolution du décor, de l'atmosphère ou un rebondissement suite aux derniers événements, sans parler à la place de ${userName} ni des personnages principaux.`
        : inSecretRoom
        ? `[Aparté privé avec ${respondingChar.name}] : Tu es seul(e) à l’écart avec ${userName}. Engage ou poursuis cet échange privé de manière naturelle et cohérente avec ton caractère.`
        : `[Direction de scène] : À toi d'intervenir maintenant en tant que ${respondingChar.name} dans la continuité immédiate de la scène.`,
    });
  }

  const characterTokens = estimateTokens(charBlock);
  const personaTokens = estimateTokens(personaBlock);
  const memoryAndBaseTokens = estimateTokens(memoryBlock);
  const loreTokens = estimateTokens(loreBlock);
  const historyTokens = estimateTokens(
    apiMessages.map((m) => m.content).join('\n')
  );
  const rulesTokens = estimateTokens(rulesBlock);

  return {
    systemInstruction,
    apiMessages,
    breakdown: {
      characterTokens: characterTokens + rulesTokens,
      personaTokens,
      memoryAndBaseTokens,
      loreTokens,
      historyTokens,
      totalTokens:
        characterTokens +
        rulesTokens +
        personaTokens +
        memoryAndBaseTokens +
        loreTokens +
        historyTokens,
      activeLoreTitles: triggeredEntries.map((e) => e.title),
      includedMessagesCount: recentMessages.length,
    },
  };
}
