/**
 * Construit nativement le prompt de génération de portrait à partir des champs séparés
 * (Nom, Description physique, Personnalité/Expression, Contexte, et Prompt d'ambiance ajouté par l'utilisateur).
 * Cadrage serré buste / visage (style AuraAI) pour persistance optimale des personnages.
 */
export function buildNativePortraitPrompt(params: {
  roleLabel: 'Persona' | 'Personnage';
  name: string;
  physicalDescription?: string;
  personality?: string;
  contextHint?: string;
  extraMoodPrompt?: string;
}): string {
  const { name, physicalDescription, personality, contextHint, extraMoodPrompt } = params;

  const segments: string[] = [];
  const cleanName = name.trim() || 'Personnage';
  segments.push(`Portrait cinématographique serré (cadrage buste et visage) de ${cleanName}`);

  if (physicalDescription?.trim()) {
    segments.push(`Apparence physique : ${physicalDescription.trim()}`);
  }

  if (personality?.trim()) {
    const concisePersonality = personality.trim().replace(/\s+/g, ' ').slice(0, 140);
    segments.push(`Expression faciale et regard reflétant sa personnalité : ${concisePersonality}`);
  }

  if (contextHint?.trim()) {
    segments.push(`Ambiance de fond : ${contextHint.trim().slice(0, 100)}`);
  }

  if (extraMoodPrompt?.trim()) {
    segments.push(`Décor, éclairage et style : ${extraMoodPrompt.trim()}`);
  } else {
    segments.push(
      'Cadrage buste rapproché centré sur le visage, regard net et expressif, éclairage atmosphérique travaillé, rendu réaliste / concept art haute qualité, sans texte'
    );
  }

  return segments.join('. ');
}
