
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#111318">
<title>Astra Chat</title>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;background:#111318;color:#f4f4f5;font-family:system-ui,Arial,sans-serif;display:flex;justify-content:center}
.app{width:100%;max-width:850px;height:100dvh;display:flex;flex-direction:column;padding:0 14px}
header{min-height:62px;display:flex;align-items:center;gap:11px;border-bottom:1px solid #292c34;font-weight:700;font-size:19px}
.logo{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;background:#155e4b;color:#d1fae5}
.status{margin-left:auto;font-size:12px;color:#9ca3af}
#messages{flex:1;overflow-y:auto;padding:18px 2px 24px;display:flex;flex-direction:column;gap:14px}
.message{max-width:88%;padding:12px 15px;border-radius:17px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px}
.assistant{align-self:flex-start;background:#242832}
.user{align-self:flex-end;background:#17634f}
.error{color:#fecaca;border:1px solid #7f1d1d;background:#351c22}
.composer-wrap{padding:10px 0 max(14px,env(safe-area-inset-bottom))}
form{display:flex;align-items:flex-end;gap:9px;padding:9px;background:#222630;border:1px solid #343946;border-radius:18px}
textarea{flex:1;resize:none;max-height:140px;min-height:42px;border:0;outline:0;background:transparent;color:#fff;padding:10px 7px;font:inherit;font-size:15px}
textarea::placeholder{color:#9ca3af}
button{border:0;border-radius:13px;min-width:44px;height:44px;padding:0 14px;background:#10a37f;color:white;font-size:15px;font-weight:650}
button:disabled{opacity:.45}
.hint{text-align:center;color:#858b98;font-size:11px;padding-top:8px}
.auth-screen{position:fixed;inset:0;background:#111318;display:grid;place-items:center;padding:20px;z-index:5}
.auth-card{width:min(100%,390px);background:#1b1f28;border:1px solid #343946;border-radius:22px;padding:24px}
.auth-card h1{margin:0 0 8px;font-size:24px}
.auth-card p{color:#9ca3af;font-size:14px;line-height:1.45}
.auth-card input{width:100%;height:48px;border-radius:12px;border:1px solid #3b414e;background:#11151c;color:white;padding:0 13px;font-size:15px;margin:7px 0}
.auth-actions{display:flex;gap:9px;margin-top:12px}
.auth-actions button{flex:1}
.secondary{background:#343946}
.auth-note{min-height:36px;font-size:13px;color:#cbd5e1;margin-top:12px}
.toolbar{display:flex;align-items:center;gap:8px;margin-left:auto}
.hidden{display:none!important}
@media(max-width:480px){.app{padding:0 10px}.message{max-width:94%}}
</style>
</head>
<body>
<section class="auth-screen" id="authScreen">
<div class="auth-card">
<h1>✦ Astra Chat</h1>
<p>Войди или создай аккаунт, чтобы сохранять переписку.</p>
<form id="authForm" style="display:block;background:none;border:0;padding:0">
<input id="email" type="email" placeholder="Электронная почта" autocomplete="email" required>
<input id="password" type="password" placeholder="Пароль (не менее 6 символов)" minlength="6" required>
<div class="auth-actions">
<button type="button" id="signIn">Войти</button>
<button type="button" id="signUp" class="secondary">Регистрация</button>
</div>
</form>
<div class="auth-note" id="authNote"></div>
</div>
</section>
<main class="app">
<header>
<div class="logo">✦</div><span>Astra Chat</span>
<div class="toolbar">
<span class="status" id="status">Не выполнен вход</span>
<button id="signOut" class="hidden" type="button">Выйти</button>
</div>
</header>
<section id="messages" aria-live="polite">
<div class="message assistant">Привет! Войди в аккаунт, чтобы начать общение.</div>
</section>
<div class="composer-wrap">
<form id="chatForm">
<textarea id="prompt" rows="1" placeholder="Напиши сообщение..." disabled></textarea>
<button id="sendButton" type="submit" disabled>➤</button>
</form>
<div class="hint">История сохраняется в твоём аккаунте.</div>
</div>
</main>
<script>
const SUPABASE_URL="https://dfeykezocvrrkmyuvril.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_axBT9l8YFxu__o0d2nuo_g_4FCV_En1";
const supabase=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);

const form=document.getElementById("chatForm");
const promptInput=document.getElementById("prompt");
const messagesEl=document.getElementById("messages");
const sendButton=document.getElementById("sendButton");
const statusEl=document.getElementById("status");
const authScreen=document.getElementById("authScreen");
const authNote=document.getElementById("authNote");
const signOutButton=document.getElementById("signOut");
const history=[];
let currentUser=null;

function addMessage(text,role,extraClass=""){
const node=document.createElement("div");
node.className=`message ${role} ${extraClass}`.trim();
node.textContent=text;
messagesEl.appendChild(node);
messagesEl.scrollTop=messagesEl.scrollHeight;
return node;
}

function resetChatView(){
messagesEl.replaceChildren();
history.length=0;
}

async function saveMessage(role,content){
const {error}=await supabase.from("chat_messages").insert({
user_id:currentUser.id,role,content
});
if(error)throw error;
}

async function loadHistory(){
resetChatView();
const {data,error}=await supabase.from("chat_messages")
.select("id, role, content, created_at")
.eq("user_id",currentUser.id)
.order("created_at",{ascending:true}).limit(500);
if(error)throw error;
for(const item of data||[]){
history.push({role:item.role,content:item.content});
addMessage(item.content,item.role);
}
if(!data||data.length===0){
addMessage("Привет! Я Astra Chat. Напиши сообщение!","assistant");
}
}

async function enterApp(user){
currentUser=user;
authScreen.classList.add("hidden");
signOutButton.classList.remove("hidden");
promptInput.disabled=false;
sendButton.disabled=false;
statusEl.textContent=user.email||"В сети";
try{await loadHistory();}
catch(error){addMessage("Ошибка истории: "+error.message,"assistant","error");}
}

async function authenticate(mode){
authNote.textContent="Проверяем данные…";
const email=document.getElementById("email").value.trim();
const password=document.getElementById("password").value;
if(!email||password.length<6){
authNote.textContent="Укажи почту и пароль не короче 6 символов.";
return;
}
const result=mode==="signup"
?await supabase.auth.signUp({email,password})
:await supabase.auth.signInWithPassword({email,password});
if(result.error){
authNote.textContent=result.error.message;
return;
}
if(mode==="signup"&&!result.data.session){
authNote.textContent="Аккаунт создан. Проверь почту и подтверди адрес, затем войди.";
return;
}
authNote.textContent="Вход выполнен.";
await enterApp(result.data.user);
}

document.getElementById("signIn").addEventListener("click",()=>authenticate("signin").catch(e=>authNote.textContent=e.message));
document.getElementById("signUp").addEventListener("click",()=>authenticate("signup").catch(e=>authNote.textContent=e.message));

signOutButton.addEventListener("click",async()=>{
const {error}=await supabase.auth.signOut();
if(error){addMessage(error.message,"assistant","error");return;}
currentUser=null;
resetChatView();
promptInput.disabled=true;
sendButton.disabled=true;
signOutButton.classList.add("hidden");
statusEl.textContent="Не выполнен вход";
authNote.textContent="Ты вышел из аккаунта.";
authScreen.classList.remove("hidden");
});

promptInput.addEventListener("input",()=>{
promptInput.style.height="auto";
promptInput.style.height=Math.min(promptInput.scrollHeight,140)+"px";
});

promptInput.addEventListener("keydown",event=>{
if(event.key==="Enter"&&!event.shiftKey){
event.preventDefault();
form.requestSubmit();
}
});

form.addEventListener("submit",async event=>{
event.preventDefault();
const text=promptInput.value.trim();
if(!text||sendButton.disabled||!currentUser)return;

addMessage(text,"user");
history.push({role:"user",content:text});
promptInput.value="";
promptInput.style.height="auto";
sendButton.disabled=true;
statusEl.textContent="Думаю…";
const pending=addMessage("Печатает…","assistant");

try{
await saveMessage("user",text);
const response=await fetch("/api/chat",{
method:"POST",
headers:{"Content-Type":"application/json"},
body:JSON.stringify({messages:history})
});
const data=await response.json().catch(()=>({}));
if(!response.ok)throw new Error(data.error||`Ошибка сервера (${response.status})`);
if(typeof data.reply!=="string")throw new Error("Неизвестный формат ответа");

pending.textContent=data.reply;
history.push({role:"assistant",content:data.reply});
await saveMessage("assistant",data.reply);
statusEl.textContent=currentUser.email||"В сети";
}catch(error){
pending.textContent="Ошибка: "+error.message;
pending.classList.add("error");
if(history.length&&history[history.length-1].role==="user")history.pop();
statusEl.textContent="Ошибка";
}finally{
sendButton.disabled=false;
promptInput.focus();
}
});

supabase.auth.getSession().then(({data,error})=>{
if(error){authNote.textContent=error.message;return;}
if(data.session?.user)enterApp(data.session.user);
});

supabase.auth.onAuthStateChange((_event,session)=>{
if(session?.user&&(!currentUser||currentUser.id!==session.user.id)){
enterApp(session.user);
}
});
</script>
</body>
</html>
