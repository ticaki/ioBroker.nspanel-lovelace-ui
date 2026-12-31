import type { KnobText } from '../types/knob';

/**
 * Texts of the user interface of the knob (message `knobCfg`). They go to the display in one field each separated by
 * `?`, so none may contain `?` or `~`.
 */
const KNOB_INTERFACE_TEXTS: Readonly<Record<ioBroker.Languages, Readonly<Record<KnobText, string>>>> = {
    en: {
        on: 'On',
        off: 'Off',
        close: 'Close',
        whiteTone: 'White tone',
        color: 'Color',
        saturation: 'Saturation',
        brightness: 'Brightness',
        notDisplayable: 'Cannot be shown here',
        noAnswer: 'No answer',
    },
    de: {
        on: 'An',
        off: 'Aus',
        close: 'Schließen',
        whiteTone: 'Weißton',
        color: 'Farbe',
        saturation: 'Sättigung',
        brightness: 'Helligkeit',
        notDisplayable: 'Hier nicht darstellbar',
        noAnswer: 'Keine Antwort',
    },
    es: {
        on: 'Encendido',
        off: 'Apagado',
        close: 'Cerrar',
        whiteTone: 'Tono de blanco',
        color: 'Color',
        saturation: 'Saturación',
        brightness: 'Brillo',
        notDisplayable: 'No se puede mostrar aquí',
        noAnswer: 'Sin respuesta',
    },
    fr: {
        on: 'Allumé',
        off: 'Éteint',
        close: 'Fermer',
        whiteTone: 'Ton de blanc',
        color: 'Couleur',
        saturation: 'Saturation',
        brightness: 'Luminosité',
        notDisplayable: 'Non affichable ici',
        noAnswer: 'Pas de réponse',
    },
    it: {
        on: 'Acceso',
        off: 'Spento',
        close: 'Chiudi',
        whiteTone: 'Tono di bianco',
        color: 'Colore',
        saturation: 'Saturazione',
        brightness: 'Luminosità',
        notDisplayable: 'Non visualizzabile qui',
        noAnswer: 'Nessuna risposta',
    },
    nl: {
        on: 'Aan',
        off: 'Uit',
        close: 'Sluiten',
        whiteTone: 'Wittint',
        color: 'Kleur',
        saturation: 'Verzadiging',
        brightness: 'Helderheid',
        notDisplayable: 'Hier niet weer te geven',
        noAnswer: 'Geen antwoord',
    },
    pl: {
        on: 'Wł.',
        off: 'Wył.',
        close: 'Zamknij',
        whiteTone: 'Odcień bieli',
        color: 'Kolor',
        saturation: 'Nasycenie',
        brightness: 'Jasność',
        notDisplayable: 'Nie można tu wyświetlić',
        noAnswer: 'Brak odpowiedzi',
    },
    pt: {
        on: 'Ligado',
        off: 'Desligado',
        close: 'Fechar',
        whiteTone: 'Tom de branco',
        color: 'Cor',
        saturation: 'Saturação',
        brightness: 'Brilho',
        notDisplayable: 'Não pode ser exibido aqui',
        noAnswer: 'Sem resposta',
    },
    ru: {
        on: 'Вкл.',
        off: 'Выкл.',
        close: 'Закрыть',
        whiteTone: 'Оттенок белого',
        color: 'Цвет',
        saturation: 'Насыщенность',
        brightness: 'Яркость',
        notDisplayable: 'Здесь не отображается',
        noAnswer: 'Нет ответа',
    },
    uk: {
        on: 'Увімк.',
        off: 'Вимк.',
        close: 'Закрити',
        whiteTone: 'Відтінок білого',
        color: 'Колір',
        saturation: 'Насиченість',
        brightness: 'Яскравість',
        notDisplayable: 'Тут не відображається',
        noAnswer: 'Немає відповіді',
    },
    'zh-cn': {
        on: '开',
        off: '关',
        close: '关闭',
        whiteTone: '白光色调',
        color: '颜色',
        saturation: '饱和度',
        brightness: '亮度',
        notDisplayable: '此处无法显示',
        noAnswer: '无响应',
    },
};

/**
 * @param language language of the system
 * @returns the texts of the user interface of the knob, English for a language without texts
 */
export function knobTexts(language: ioBroker.Languages): Readonly<Record<KnobText, string>> {
    return KNOB_INTERFACE_TEXTS[language] ?? KNOB_INTERFACE_TEXTS.en;
}
