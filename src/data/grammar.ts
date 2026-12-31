export interface Pattern { step: string; name: string; tip: string }
const T = `
A1.0|Thick and thin vowels|Endings copy the word's last vowel. а о ұ ы are thick, ә ө ү і е are thin: қала-лар, үй-лер.
A1.1|Polite and friendly "you"|Use сіз with elders and strangers, сен with friends: қалайсыз? and қалайсың?
A1.2|I am, you are|Add the person to the noun: студент-пін "I am a student", дәрігер-сіз "you are a doctor".
A1.3|Not, and yes/no questions|емес makes "not". A question ends with ма/ме, ба/бе or па/пе.
A1.4|This and that|бұл is "this", анау is "that over there". There is no word for "is".
A1.5|Plural and numbers|Plural is -лар/-лер, -дар/-дер, -тар/-тер. After a number there is no plural: екі кітап.
A1.6|In, at, there is|-да/-де/-та/-те means "in, at, on". бар is "there is", жоқ is "there isn't".
A1.7|My, your, his|кітаб-ым "my book", кітаб-ың "your book", кітаб-ы "his or her book". п, қ, к soften to б, ғ, г.
A1.8|To, and polite commands|-ға/-ге/-қа/-ке means "to". Polite commands end in -ыңыз/-іңіз: барыңыз.
A1.9|Present and future|One form for "I go" and "I will go": бар-а-мын. Negative: бар-ма-й-мын.
A1.10|Telling the time|"At nine" is сағат тоғыз-да. The time now is just сағат тоғыз.
A1.11|From and with|-дан/-ден/-тан/-тен/-нан/-нен is "from". -мен/-бен/-пен is "with" or "by".
A1.12|The object ending|A specific thing you act on takes -ды/-ді/-ты/-ті/-ны/-ні: кітапты оқимын.
A1.13|Of, and "I need"|-ның/-дың/-тың means "of". Need uses маған: маған су керек.
A1.14|Happening right now|-ып + жатыр/тұр/отыр/жүр shows an action in progress: оқып жатырмын.
A1.15|The past|-ды/-ді/-ты/-ті plus a short ending: бардым, бардың, барды, бардық.
A1.16|Endings after "my" and "his"|After "my" and "your", "to" is just -а/-е: үйім-е. After "his", an н appears: үйі-н-де.
A2.1|Doing one thing, then another|-ып/-іп/-п links actions. Only the last verb shows time and person: барып, алдым.
A2.2|On, under, next to|үстелдің үстінде = "of the table, at its top". The first noun takes "of".
A2.3|Mine, yours, whose|-нікі/-дікі/-тікі makes "mine, Arman's": менікі, Армандікі. Pronouns change shape: оны, оған, маған.
A2.4|Comparing, with and without|-рақ/-рек or -ырақ/-ірек is "more". ең is "most". -лы/-лі is "with", -сыз/-сіз is "without".
A2.5|May and may not|Verb + -уға/-уге + бола ма? asks permission. болмайды says no.
A2.6|Want to|Verb + -ғым/-гім/-қым/-кім + келеді: барғым келеді "I want to go".
A2.7|Need to|Verb + -у + "my" + керек: баруым керек "I need to go".
A2.8|Can and can't|Verb + -а/-е/-й + аламын: бара аламын "I can go". Can't: бара алмаймын.
A2.9|If|-са/-се plus a short ending: барсам "if I go", келсең "if you come".
A2.10|Let's|-айық/-ейік means "let's": барайық. -айын/-ейін means "let me".
A2.11|Liking, nobody, never|маған ... ұнайды = "I like ...". ешкім, ештеңе, ешқашан always need a negative verb.
A2.12|Was, dates, order|еді is "was". Order numbers take -ыншы/-інші/-ншы: бесінші.
A2.13|Have done|-ған/-ген/-қан/-кен tells of experience: болғанмын "I have been".
A2.14|Used to, and "was done"|-атын/-етін means "used to". -ыл-/-ін- turns "open" into "be opened": ашылды.
B1.1|In order to, because, so|-у үшін "in order to", өйткені "because", сондықтан "so", туралы "about".
B1.2|The person who ...|The describing clause goes first, with -ған or -атын: кеше келген қонақ "the guest who came yesterday".
B1.3|I know that ...|-ған + possessive + object ending makes "that he came": келгенін білемін.
B1.4|Saying and thinking|деп links a quote to the verb: дұрыс деп ойлаймын "I think it is right".
B1.5|Intending, probably|-мақ/-пақ is "intend to". -ар/-ер or шығар is "probably".
B1.6|Helper verbs|A second verb adds colour: ұмытып кеттім "I went and forgot", жазып алдым "wrote it down for myself".
B1.7|Myself, own|өз is "own", өзім "myself". -ын-/-ін- makes a verb act on yourself: жуыну, киіну.
B1.8|Making someone do it|-т-, -дыр-/-дір- or -қыз-/-гіз- adds "make": күлдірді "made laugh". -ыл- makes it passive.
B1.9|Hearsay and surprise|-ыпты/-іпті says you only heard it or just found out. екен is "it turns out".
B1.10|When, after, before|келгенде "when ... came", біткеннен кейін "after ... ended", ұйықтамас бұрын "before sleeping".
B1.11|Until, since, every time|-ғанша "until", -ғалы "since", -ған сайын "every time", дейін "up to", бері "since".
B1.12|If it were|-са ... -ар едім: уақытым болса, барар едім "if I had time, I would go".
B1.13|Although, both, either|-са да "although", әрі ... әрі "both ... and", не ... не "either ... or".`
export const PATTERNS: Pattern[] = T.trim().split('\n').map(l => { const [step, name, tip] = l.split('|'); return { step, name, tip } })
export const STEPS = PATTERNS.map(p => p.step)
export const stepIndex = (s: string) => STEPS.indexOf(s)
