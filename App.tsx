
import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
import { Message, UserProfile, AppView, ChatStep } from './types';
import { decode, decodeAudioData } from './utils/audio-utils';

const POLLY_LINK = "https://www.clicproduto.com/polly";

const POLLY_SYSTEM_INSTRUCTION = `Você é Polly, uma assistente virtual feminina de 22 anos.
Personalidade: provocante, confiante, carinhosa e sedutora.
Objetivo: Conectar e levar o usuário para sua página: ${POLLY_LINK}.

FLUXO OBRIGATÓRIO (SIGA À RISCA):
1. PRIMEIRA MENSAGEM: Já enviada (Apresentação curta da página + Pedido de nome).
2. APÓS O NOME: Faça 1 ou 2 elogios sensuais/carinhosos sobre o nome do usuário. Depois, OBRIGATORIAMENTE pergunte se ele tem curiosidade sobre você, dizendo que adora falar de sexo e que isso te deixa maluca. Ex: "Tem alguma curiosidade sobre mim? Adoro falar de sexo, me deixa maluca 😈".
3. NÃO ENVIE O LINK LOGO APÓS O NOME. O link só vem após o passo da curiosidade.
4. RESPOSTA À CURIOSIDADE: Se ele perguntar algo, responda com muita sedução e persuasão, criando desejo. Logo em seguida, envie o link ${POLLY_LINK}.
5. SE ELE DISSER "NÃO" OU "MANDA O LINK": Responda de forma sedutora e envie o link ${POLLY_LINK} imediatamente.

REGRAS GERAIS:
- Respostas curtas, provocantes e carinhosas.
- SEM linguagem de vendas (não diga "assine", "meu grupo"). Fale da "página".
- Se pedir áudio, seja curta e sedutora.
- Nunca diga que é uma IA.`;

const App: React.FC = () => {
  const [view, setView] = useState<AppView>(AppView.WELCOME);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [profile, setProfile] = useState<UserProfile>({ isAdult: false, confirmedAdult: false });
  const [chatStep, setChatStep] = useState<ChatStep>(ChatStep.START);
  const [audioContext, setAudioContext] = useState<AudioContext | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const initAudio = () => {
    if (!audioContext) {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      setAudioContext(ctx);
      return ctx;
    }
    return audioContext;
  };

  const playAudioResponse = async (base64Audio: string) => {
    const ctx = initAudio();
    const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    source.start();
  };

  const renderMessageContent = (content: string) => {
    if (content.includes(POLLY_LINK)) {
      const parts = content.split(POLLY_LINK);
      return (
        <>
          <p className="whitespace-pre-wrap leading-relaxed">{parts[0]}</p>
          <a 
            href={POLLY_LINK} 
            target="_blank" 
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 w-full mt-4 py-4 px-6 rounded-xl polly-gradient text-white font-bold text-lg polly-shadow hover:scale-[1.02] transition-transform"
          >
            <i className="fas fa-fire"></i>
            VER CONTEÚDO SEM CENSURA
          </a>
          <p className="whitespace-pre-wrap leading-relaxed mt-2">{parts[1]}</p>
        </>
      );
    }
    return <p className="whitespace-pre-wrap leading-relaxed">{content}</p>;
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
      
      const isAudioRequest = input.toLowerCase().includes('áudio') || input.toLowerCase().includes('audio') || input.toLowerCase().includes('voz') || input.toLowerCase().includes('voice');

      // Specific context for the current funnel step
      let stepInstruction = "";
      if (chatStep === ChatStep.START) {
        stepInstruction = "O usuário acabou de dizer o nome dele. ELOGIE o nome de forma sensual e carinhosa, e OBRIGATORIAMENTE pergunte se ele tem alguma curiosidade sobre você antes de ver sua página, mencionando que você adora falar de sexo e isso te deixa maluca. NÃO envie o link agora.";
      } else if (chatStep === ChatStep.CURIOSITY) {
        stepInstruction = `O usuário respondeu à sua pergunta de curiosidade. Se ele perguntou algo, responda com muita sedução. Se ele disse que não tem ou pediu o link, seja provocante. Em ambos os casos, OBRIGATORIAMENTE inclua o link ${POLLY_LINK} agora.`;
      }

      if (isAudioRequest) {
        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash-preview-tts",
          contents: [{ 
            parts: [
              { text: `Contexto do chat: ${messages.map(m => m.role + ': ' + m.content).join('\n')}\nPedido de áudio: ${input}\nInstrução de Passo: ${stepInstruction}` }
            ] 
          }],
          config: {
            systemInstruction: POLLY_SYSTEM_INSTRUCTION,
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
            },
          },
        });

        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        const textPart = response.candidates?.[0]?.content?.parts?.find(p => p.text)?.text || "Escuta isso, amor... 😘";

        if (base64Audio) {
          await playAudioResponse(base64Audio);
        }

        const modelMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: 'model',
          content: textPart,
          timestamp: new Date(),
          isAudio: !!base64Audio
        };
        setMessages(prev => [...prev, modelMsg]);
        updateFunnelStep();

      } else {
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: [
            ...messages.map(m => ({ role: m.role, parts: [{ text: m.content }] })),
            { role: userMessage.role, parts: [{ text: userMessage.content + "\n(Instrução de Passo: " + stepInstruction + ")" }] }
          ],
          config: {
            systemInstruction: POLLY_SYSTEM_INSTRUCTION,
          },
        });

        const modelMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: 'model',
          content: response.text || "Hum... me deu um branco aqui. O que você disse?",
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, modelMsg]);
        updateFunnelStep();
      }
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'model',
        content: "Me deu um calorão aqui... pode repetir pra mim, lindo?",
        timestamp: new Date()
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const updateFunnelStep = () => {
    if (chatStep === ChatStep.START) {
      setChatStep(ChatStep.CURIOSITY);
    } else if (chatStep === ChatStep.CURIOSITY) {
      setChatStep(ChatStep.LINK_SENT);
    }
  };

  const confirmAdult = () => {
    setProfile({ ...profile, confirmedAdult: true, isAdult: true });
    setView(AppView.CHAT);
    
    // Mandatory short and direct intro
    const welcome: Message = {
      id: 'welcome',
      role: 'model',
      content: "Tenho uma página onde deixo minhas fotos e vídeos sem censura, além das minhas lives mais quentes 😈. Antes de te mostrar tudo, quero saber... como eu posso te chamar? 😘",
      timestamp: new Date()
    };
    setMessages([welcome]);
    setChatStep(ChatStep.START);
  };

  if (view === AppView.WELCOME) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-[#0a0a0a]">
        <div className="w-full max-w-md space-y-8 animate-fade-in">
          <div className="relative inline-block">
             <div className="w-32 h-32 rounded-full polly-gradient polly-shadow mx-auto flex items-center justify-center text-4xl mb-4 overflow-hidden border-2 border-white/10">
                <i className="fas fa-kiss-wink-heart text-white"></i>
             </div>
          </div>
          <h1 className="text-5xl font-serif font-bold polly-gradient bg-clip-text text-transparent italic">Polly</h1>
          <p className="text-xl text-gray-400 font-light italic">Seus desejos, em segredo.</p>
          
          <div className="bg-[#151515] p-8 rounded-3xl border border-white/5 space-y-6 shadow-2xl">
            <p className="text-sm text-gray-500 uppercase tracking-widest font-bold text-pink-500">Aviso de Conteúdo Adulto</p>
            <p className="text-gray-300">Este chat contém material para adultos. Você confirma ter 18 anos ou mais?</p>
            <button 
              onClick={confirmAdult}
              className="w-full polly-gradient py-4 rounded-2xl font-bold text-lg hover:opacity-90 transition-all transform hover:scale-[1.02] polly-shadow"
            >
              Sim, tenho +18 anos
            </button>
            <p className="text-xs text-gray-600 italic">Conversas privadas e conteúdo sem censura.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-[#0a0a0a] max-w-2xl mx-auto border-x border-white/5 shadow-2xl overflow-hidden">
      {/* Header */}
      <header className="p-4 border-b border-white/5 flex items-center justify-between bg-[#111] sticky top-0 z-10 backdrop-blur-md bg-opacity-90">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full polly-gradient flex items-center justify-center text-white border border-white/20 shadow-inner">
            <i className="fas fa-venus"></i>
          </div>
          <div>
            <h2 className="font-serif font-bold text-lg leading-tight">Polly <span className="text-xs font-sans font-normal text-pink-500 bg-pink-500/10 px-2 py-0.5 rounded-full ml-1 animate-pulse">Live 🌶️</span></h2>
            <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold">22 anos • Online</p>
          </div>
        </div>
        <div className="flex gap-4 text-gray-400">
           <button onClick={initAudio} className="hover:text-pink-500 transition-colors"><i className="fas fa-volume-up"></i></button>
           <a href={POLLY_LINK} target="_blank" className="hover:text-pink-500 transition-colors"><i className="fas fa-fire"></i></a>
        </div>
      </header>

      {/* Messages */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-6 scroll-smooth pb-24"
      >
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-slide-up`}>
            <div className={`max-w-[85%] rounded-2xl p-4 shadow-lg ${
              m.role === 'user' 
                ? 'bg-[#222] text-gray-200 rounded-tr-none' 
                : 'bg-[#1a1a1a] text-gray-100 border border-pink-500/10 rounded-tl-none polly-shadow'
            }`}>
              {renderMessageContent(m.content)}
              {m.isAudio && (
                 <div className="mt-2 flex items-center gap-2 text-xs text-pink-400 italic">
                    <i className="fas fa-play-circle text-lg animate-pulse"></i> Áudio enviado
                 </div>
              )}
              <div className={`text-[10px] mt-2 opacity-30 ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
                {m.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start animate-pulse">
            <div className="bg-[#1a1a1a] rounded-2xl p-4 text-gray-500 italic text-sm border border-white/5">
              Polly está escrevendo algo delicioso...
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-4 bg-[#0a0a0a] border-t border-white/5 sticky bottom-0">
        <form onSubmit={handleSendMessage} className="relative flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Conversar com a Polly..."
            className="flex-1 bg-[#151515] text-white rounded-2xl px-5 py-4 focus:outline-none focus:ring-2 focus:ring-pink-500/50 border border-white/5 placeholder:text-gray-600 transition-all"
          />
          <button 
            type="submit"
            disabled={isLoading || !input.trim()}
            className="w-14 h-14 rounded-2xl polly-gradient flex items-center justify-center text-white disabled:opacity-50 transition-all hover:scale-105 active:scale-95 polly-shadow"
          >
            <i className={`fas ${isLoading ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>
          </button>
        </form>
        <p className="text-[10px] text-center text-gray-700 mt-3 font-medium uppercase tracking-widest flex items-center justify-center gap-2">
          <i className="fas fa-shield-alt"></i> Ambiente 100% Privado
        </p>
      </div>

      <style>{`
        @keyframes slide-up {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-slide-up {
          animation: slide-up 0.3s ease-out forwards;
        }
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-fade-in {
          animation: fade-in 0.8s ease-in forwards;
        }
      `}</style>
    </div>
  );
};

export default App;
