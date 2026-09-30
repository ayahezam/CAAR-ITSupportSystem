"""
AI-assisted ticket triage via Groq's free-tier LLM API (OpenAI-compatible
chat completions). Two jobs, both best-effort and optional:

1. generate_clarifying_questions -- at submission time, ask up to 3 short
   diagnostic questions about the employee's problem description.
2. generate_recommendation_narrative -- a short written analysis for the IT
   manager. When a deterministic repair-vs-replace verdict is available
   (see apps.inventory.models.Equipement.repair_or_replace_recommendation
   -- hardware wear-and-tear only), the LLM explains it in plain language
   and never contradicts it. That algorithm has nothing to say about
   software/config/security issues (a crash, a virus, a bad update, a
   phishing click) -- there's no hardware to age or cost out. For those,
   or whenever there's no equipment/verdict to lean on at all, the LLM
   gives its own opinion instead: likely cause, recommended remediation,
   urgency -- clearly framed as its own read, not a costed calculation.

Neither function raises: if GROQ_API_KEY isn't configured, or the call
fails/times out/returns something unparseable, they return an empty
result so ticket submission and viewing are never blocked by the LLM.
"""

import json
import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"
REQUEST_TIMEOUT = 8  # seconds -- Groq is fast; fail closed rather than hang a request


def _chat(messages, *, max_tokens=400, temperature=0.3):
    """Low-level call to Groq's chat completions endpoint. Returns the
    assistant's raw text content, or None on any failure."""
    if not settings.GROQ_API_KEY:
        return None

    try:
        resp = requests.post(
            GROQ_CHAT_URL,
            headers={
                "Authorization": f"Bearer {settings.GROQ_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": settings.GROQ_MODEL,
                "messages": messages,
                "max_tokens": max_tokens,
                "temperature": temperature,
            },
            timeout=REQUEST_TIMEOUT,
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]
    except Exception:
        logger.warning("Groq API call failed", exc_info=True)
        return None


def generate_clarifying_questions(description, equipement_label=None):
    """
    Up to 3 short diagnostic questions (in French) about the employee's
    problem, meant to surface details useful for an eventual repair-vs-
    replace call (e.g. "does it still power on at all?", "is this new or
    has it happened before?"). Returns a list of 0-3 strings.
    """
    context = f" concernant l'equipement : {equipement_label}" if equipement_label else ""
    content = _chat(
        [
            {
                "role": "system",
                "content": (
                    "Tu es un assistant du support informatique interne d'une compagnie "
                    "d'assurance algerienne (CAAR). Un employe vient de decrire un probleme "
                    "technique. Pose au maximum 3 questions courtes et concretes en francais "
                    "pour clarifier le probleme et aider le technicien a diagnostiquer la panne "
                    "(ex: l'appareil s'allume-t-il, le probleme est-il recent ou recurrent, y a-t-il "
                    "eu un choc/une chute/un degat des eaux). Ne pose une question que si elle apporte "
                    "une information utile absente de la description. S'il n'y a rien a demander, "
                    "renvoie une liste vide. Reponds UNIQUEMENT avec un tableau JSON de chaines de "
                    'caracteres, ex: ["question 1", "question 2"]. Aucun autre texte.'
                ),
            },
            {"role": "user", "content": f"Description du probleme{context} : {description}"},
        ],
        max_tokens=250,
    )
    if not content:
        return []

    try:
        questions = json.loads(content)
    except ValueError:
        logger.warning("Groq clarifying-questions response wasn't valid JSON: %r", content)
        return []

    if not isinstance(questions, list):
        return []
    return [str(q).strip() for q in questions if str(q).strip()][:3]


def generate_recommendation_narrative(description, qa_pairs, equipement_label, deterministic):
    """
    A short written analysis for the IT manager, combining the employee's
    description/answers with the deterministic repair-vs-replace verdict
    (`deterministic`, the dict from Equipement.repair_or_replace_recommendation)
    when one is available and actually relevant. Returns a plain-text
    string, or None if unavailable.
    """
    qa_text = "\n".join(f"- {qa.get('question', '')} => {qa.get('answer', '')}" for qa in (qa_pairs or []))
    if deterministic:
        verdict_context = (
            f"Un algorithme deterministe a calcule ce verdict base sur l'age et les couts materiels "
            f"estimes : {deterministic['action'].upper()}. Justification chiffree : {deterministic['reason']}\n"
            "Ce verdict ne s'applique QUE si le probleme decrit est bien une usure/panne materielle "
            "(ecran, batterie, ventilateur, disque, etc.) coherente avec ce calcul de cout. Si la "
            "description ci-dessus decrit plutot un probleme logiciel, applicatif ou de securite "
            "(plantage systeme, virus, erreur logicielle, phishing, mot de passe, mise a jour ratee...), "
            "l'algorithme ne s'applique PAS a ce cas precis -- ignore-le et donne plutot ton propre avis "
            "(voir consignes)."
        )
    else:
        verdict_context = (
            "Aucun verdict chiffre disponible (pas d'equipement lie a ce ticket, ou couts non "
            "configures pour ce type d'equipement) -- donne ton propre avis (voir consignes)."
        )

    content = _chat(
        [
            {
                "role": "system",
                "content": (
                    "Tu es un assistant qui aide le responsable informatique (DSI) d'une compagnie "
                    "d'assurance algerienne (CAAR) a analyser un ticket de support. Deux cas de figure :\n"
                    "1. PROBLEME MATERIEL avec un verdict deterministe fourni et applicable (usure/panne "
                    "physique de l'equipement) : explique ce verdict clairement au manager, en tenant "
                    "compte du contexte qualitatif fourni par l'employe. Tu ne dois JAMAIS le contredire "
                    "ou proposer une action differente dans ce cas.\n"
                    "2. TOUT AUTRE CAS (probleme logiciel/applicatif/de securite, ou pas de verdict "
                    "materiel disponible/applicable) : l'algorithme de cout materiel n'a rien a dire ici. "
                    "Donne alors ton propre avis professionnel a la place : cause probable, action "
                    "recommandee concrete (ex: reinstallation, analyse antivirus, restauration depuis "
                    "sauvegarde, reinitialisation de mot de passe, escalade vers la securite si phishing/"
                    "ransomware), et niveau d'urgence. Precise que c'est ton evaluation, pas un calcul "
                    "materiel chiffre.\n"
                    "Dans les deux cas : ecris un court paragraphe (3-5 phrases maximum, en francais), "
                    "concis et actionnable, sans introduction ni formules de politesse. Reponds "
                    "uniquement avec ce paragraphe."
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Equipement concerne : {equipement_label or 'non precise'}\n"
                    f"Description du probleme : {description}\n"
                    f"Details complementaires recueillis aupres de l'employe :\n{qa_text or '(aucun)'}\n\n"
                    f"{verdict_context}"
                ),
            },
        ],
        max_tokens=350,
    )
    return content.strip() if content else None
