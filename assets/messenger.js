// Связь: личные переписки и постоянное избранное
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const SUPABASE_URL='https://dfeykezocvrrkmyuvril.supabase.co';
const SUPABASE_KEY='sb_publishable_axBT9l8YFxu__o0d2nuo_g_4FCV_En1';
const supabase=createClient(SUPABASE_URL,SUPABASE_KEY);
const $=id=>document.getElementById(id);
const messages=$('messages'),input=$('input'),send=$('send');
let session=null,channel=null,globalMessageChannel=null,selectedFile=null,lastSent=0,activeConversation=null,activePartner=null,chatCache=[],favoriteIds=new Set(),listMode='chats';
const rendered=new Set();
function notice(t){const el=document.createElement('div');el.className='notice';el.textContent=t;messages.append(el);messages.scrollTop=messages.scrollHeight;}
function currentNick(){const m=session?.user?.user_metadata||{};return (m.nickname||m.username||'Пользователь').slice(0,32);}

function showToast(text){
 const toast=document.createElement('div');toast.className='svyaz-toast';toast.textContent=text;
 document.body.append(toast);setTimeout(()=>toast.remove(),4500);
}
function notifyNewMessage(row,chat){
 const text=(row.body|| (row.media_url?'📷 Фото':'Новое сообщение')).slice(0,140);
 showToast('@'+chat.name+': '+text);
 if(typeof Notification!=='undefined'&&Notification.permission==='granted'&&document.visibilityState!=='visible'){
  try{new Notification('Новое сообщение от @'+chat.name,{body:text,tag:'svyaz-'+row.conversation_id});}catch(e){console.warn('Notification error',e);}
 }
}
async function enableNotifications(){
 if(typeof Notification==='undefined'){showToast('Системные уведомления не поддерживаются в этой версии.');return;}
 try{
  const permission=await Notification.requestPermission();
  if(permission==='granted')showToast('Уведомления включены на этом устройстве.');
  else showToast('Разреши уведомления в настройках устройства или браузера.');
 }catch(e){showToast('Не удалось включить уведомления.');}
}
async function handleGlobalMessage(payload){
 const row=payload?.new;if(!row||row.sender_id===session?.user?.id)return;
 let chat=chatCache.find(c=>c.id===row.conversation_id);
 if(!chat){await loadChats();chat=chatCache.find(c=>c.id===row.conversation_id);}
 if(!chat)return;
 chat.last=row.body||(row.media_url?'📷 Фото':'Новое сообщение');renderChatList();
 if(activeConversation===row.conversation_id){addMessage(row);if(document.visibilityState==='visible')return;}
 notifyNewMessage(row,chat);
}
function startGlobalMessageListener(){
 if(globalMessageChannel){supabase.removeChannel(globalMessageChannel);globalMessageChannel=null;}
 globalMessageChannel=supabase.channel('svyaz-all-messages-'+session.user.id)
  .on('postgres_changes',{event:'INSERT',schema:'public',table:'svyaz_direct_messages'},handleGlobalMessage)
  .subscribe();
}

function addMessage(d){
 if(!d||!Number.isFinite(Number(d.id))||rendered.has(String(d.id)))return;
 rendered.add(String(d.id));
 const mine=d.sender_id===session?.user?.id;
 const wrap=document.createElement('div');wrap.className='msg'+(mine?' mine':'');
 const body=document.createElement('div');body.className='body';body.textContent=d.body||'';wrap.append(body);
 if(d.media_url){const img=document.createElement('img');img.src=d.media_url;img.alt='Отправленная фотография';img.loading='lazy';wrap.append(img);}
 const time=document.createElement('div');time.className='time';time.textContent=new Date(d.created_at||Date.now()).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
 wrap.append(time);messages.append(wrap);while(messages.querySelectorAll('.msg').length>100)messages.querySelector('.msg')?.remove();messages.scrollTop=messages.scrollHeight;
}
async function loadChats(){
 const {data:mine,error}=await supabase.from('svyaz_conversation_members').select('conversation_id').eq('user_id',session.user.id);
 if(error){$('chatList').innerHTML='';$('chatList').textContent='Ошибка загрузки: '+error.message;return;}
 const ids=(mine||[]).map(x=>x.conversation_id);
 if(!ids.length){chatCache=[];favoriteIds=new Set();renderChatList();return;}
 const [{data:members,error:memberError},{data:favs,error:favError},{data:msgs}]=await Promise.all([
  supabase.from('svyaz_conversation_members').select('conversation_id,user_id').in('conversation_id',ids),
  supabase.from('svyaz_favorites').select('conversation_id').eq('user_id',session.user.id),
  supabase.from('svyaz_direct_messages').select('conversation_id,body,created_at').in('conversation_id',ids).order('created_at',{ascending:false}).limit(100)
 ]);
 if(memberError||favError){$('chatList').textContent='Не удалось загрузить список чатов.';return;}
 const otherIds=[...new Set((members||[]).filter(x=>x.user_id!==session.user.id).map(x=>x.user_id))];
 let users=[];
 if(otherIds.length){const res=await supabase.from('svyaz_accounts').select('user_id,username').in('user_id',otherIds);users=res.data||[];}
 const userMap=new Map(users.map(x=>[x.user_id,x.username]));
 const latest=new Map();for(const m of (msgs||[]))if(!latest.has(m.conversation_id))latest.set(m.conversation_id,m.body);
 const partnerMap=new Map();for(const m of (members||[]))if(m.user_id!==session.user.id)partnerMap.set(m.conversation_id,m.user_id);
 favoriteIds=new Set((favs||[]).map(x=>x.conversation_id));
 chatCache=ids.map(id=>({id,partnerId:partnerMap.get(id),name:userMap.get(partnerMap.get(id))||'Пользователь',last:latest.get(id)||'Пока нет сообщений',favorite:favoriteIds.has(id)}));
 renderChatList();
}
function renderChatList(){
 const host=$('chatList');host.innerHTML='';
 const rows=chatCache.filter(c=>listMode==='favorites'?favoriteIds.has(c.id):true);
 if(!rows.length){const empty=document.createElement('div');empty.className='notice';empty.textContent=listMode==='favorites'?'Избранных чатов пока нет. Добавь чат в избранное звёздочкой.':'Чатов пока нет. Найди человека по логину выше.';host.append(empty);return;}
 rows.sort((a,b)=>Number(b.favorite)-Number(a.favorite));
 for(const c of rows){const b=document.createElement('button');b.className='chatItem'+(c.id===activeConversation?' active':'');const name=document.createElement('strong');name.textContent=(c.favorite?'⭐ ':'')+c.name;const small=document.createElement('small');small.textContent=c.last;b.append(name,small);b.onclick=()=>openConversation(c.id,c.name,c.partnerId);host.append(b);}
}
async function searchUsers(){
 const q=$('userSearch').value.trim().toLowerCase();const host=$('searchResults');host.innerHTML='';
 if(q.length<3){const n=document.createElement('div');n.className='notice';n.textContent='Введи минимум 3 символа логина.';host.append(n);return;}
 const {data,error}=await supabase.from('svyaz_accounts').select('username,user_id').ilike('username',q+'%').neq('user_id',session.user.id).limit(10);
 if(error){const n=document.createElement('div');n.className='notice';n.textContent='Поиск не удался: '+error.message;host.append(n);return;}
 if(!data?.length){const n=document.createElement('div');n.className='notice';n.textContent='Пользователь не найден.';host.append(n);return;}
 for(const u of data){const b=document.createElement('button');b.className='userResult';b.textContent='@'+u.username;b.onclick=async()=>{try{const {data:id,error}=await supabase.rpc('svyaz_open_direct_chat',{p_other_user:u.user_id});if(error)throw error;await loadChats();$('searchResults').innerHTML='';$('userSearch').value='';await openConversation(id,u.username,u.user_id);}catch(e){notice('Не удалось открыть чат: '+e.message);}};host.append(b);}
}
async function openConversation(id,name,partnerId){
 activeConversation=id;activePartner=partnerId;$('workspace').classList.add('chat-open');$('conversationName').textContent='@'+name;
 $('favoriteBtn').classList.remove('hidden');$('favoriteBtn').textContent=favoriteIds.has(id)?'⭐':'☆';$('favoriteBtn').disabled=favoriteIds.has(id);$('favoriteBtn').title=favoriteIds.has(id)?'Этот чат уже в избранном':'Добавить в избранное';
 input.disabled=false;send.disabled=false;messages.innerHTML='';rendered.clear();
 if(channel){await supabase.removeChannel(channel);channel=null;}
 const {data,error}=await supabase.from('svyaz_direct_messages').select('id,conversation_id,sender_id,body,media_url,media_type,created_at').eq('conversation_id',id).order('id',{ascending:false}).limit(50);
 if(error){notice('Не удалось загрузить сообщения: '+error.message);return;}
 (data||[]).reverse().forEach(addMessage);if(!data?.length)notice('Это начало вашей переписки. Напиши первое сообщение!');
 channel=supabase.channel('svyaz-direct-'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'svyaz_direct_messages',filter:'conversation_id=eq.'+id},p=>addMessage(p.new)).subscribe();
 renderChatList();
}
$('enableNotifications').onclick=enableNotifications;
$('searchUser').onclick=searchUsers;$('userSearch').addEventListener('keydown',e=>{if(e.key==='Enter')searchUsers();});
$('tabChats').onclick=()=>{listMode='chats';$('tabChats').classList.remove('secondary');$('tabFavorites').classList.add('secondary');renderChatList();};
$('tabFavorites').onclick=()=>{listMode='favorites';$('tabFavorites').classList.remove('secondary');$('tabChats').classList.add('secondary');renderChatList();};
$('backChats').onclick=()=>{$('workspace').classList.remove('chat-open');};
$('favoriteBtn').onclick=async()=>{
 if(!activeConversation||favoriteIds.has(activeConversation))return;
 $('favoriteBtn').disabled=true;
 const {error}=await supabase.from('svyaz_favorites').insert({user_id:session.user.id,conversation_id:activeConversation});
 if(error){notice('Не удалось добавить в избранное: '+error.message);$('favoriteBtn').disabled=false;return;}
 favoriteIds.add(activeConversation);$('favoriteBtn').textContent='⭐';$('favoriteBtn').title='Этот чат навсегда в избранном';await loadChats();
};
async function startChat(){
 if(!session)return;
 $('auth').classList.add('hidden');$('logout').classList.remove('hidden');$('avatarBtn').classList.remove('hidden');
 $('status').textContent='Подключено';send.disabled=true;input.disabled=true;
 await loadChats();
 startGlobalMessageListener();
 messages.innerHTML='<div class="notice">Найди человека по логину, чтобы начать личную переписку.</div>';
}
function showAuthError(t){$('authError').textContent=t;}
function setAuthMode(mode){
 const reg=mode==='register';
 $('registerForm').classList.toggle('hidden',!reg);
 $('loginForm').classList.toggle('hidden',reg);
 $('showRegister').classList.toggle('secondary',!reg);
 $('showLogin').classList.toggle('secondary',reg);
 $('authHint').textContent=reg?'Создай аккаунт: придумай логин и пароль. Почта не нужна.':'Введи свой логин и пароль.';
 showAuthError('');
}
$('showRegister').onclick=()=>setAuthMode('register');
$('showLogin').onclick=()=>setAuthMode('login');
const EDGE_ANON_JWT='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRmZXlrZXpvY3ZycmtteXV2cmlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczODg3NjMsImV4cCI6MjExMjk2NDc2M30.uf_vrJom-SIXQhgYTq3g1hItXLuwo8yan8pwPUQbLtU';
async function callUsernameAuth(action,username,password){
 const {data,error}=await supabase.functions.invoke('username-auth',{
  body:{action,username,password,nickname:username},
  headers:{Authorization:'Bearer '+EDGE_ANON_JWT}
 });
 if(error){
  let message=error.message||'Ошибка авторизации.';
  try{const payload=await error.context.json();if(payload?.error)message=payload.error;}catch{}
  throw new Error(message);
 }
 if(data?.error)throw new Error(data.error);
 if(!data?.session?.access_token||!data?.session?.refresh_token)throw new Error('Сервер не вернул сессию. Попробуй ещё раз.');
 const {data:sessionData,error:setError}=await supabase.auth.setSession({
  access_token:data.session.access_token,
  refresh_token:data.session.refresh_token
 });
 if(setError)throw setError;
 session=sessionData.session;
}
async function uploadAvatar(file){
 if(!file||!session)return null;
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){showAuthError('Аватарка должна быть JPG, PNG или WebP до 8 МБ.');return null;}
 const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
 const path=session.user.id+'/avatar-'+Date.now()+'.'+ext;
 const {error}=await supabase.storage.from('svyaz-photos').upload(path,file,{contentType:file.type,upsert:true});
 if(error){showAuthError('Не удалось загрузить аватар: '+error.message);return null;}
 return supabase.storage.from('svyaz-photos').getPublicUrl(path).data.publicUrl;
}
async function saveAvatar(file){
 const url=await uploadAvatar(file);if(!url)return;
 const {error}=await supabase.auth.updateUser({data:{avatar_url:url}});
 if(error){showAuthError('Аватар загрузился, но профиль не обновился: '+error.message);return;}
 session.user.user_metadata.avatar_url=url;showAuthError('Аватар обновлён.');
}
$('registerBtn').onclick=async()=>{
 const username=$('registerUsername').value.trim().toLowerCase();
 const password=$('password').value,password2=$('password2').value;
 if(!/^[a-z0-9_]{3,24}$/.test(username)){showAuthError('Логин: от 3 до 24 символов, только латинские буквы, цифры и _.');return;}
 if(password.length<8){showAuthError('Пароль должен быть не короче 8 символов.');return;}
 if(password!==password2){showAuthError('Пароли не совпадают.');return;}
 $('registerBtn').disabled=true;showAuthError('Создаём аккаунт…');
 try{
  await callUsernameAuth('register',username,password);
  const file=$('avatarFile').files?.[0];if(file)await saveAvatar(file);
  await startChat();
 }catch(error){showAuthError('Не удалось создать аккаунт: '+error.message);}
 finally{$('registerBtn').disabled=false;}
};
$('loginBtn').onclick=async()=>{
 const username=$('loginUsername').value.trim().toLowerCase();
 const password=$('loginPassword').value;
 if(!username||!password){showAuthError('Введи логин и пароль.');return;}
 $('loginBtn').disabled=true;showAuthError('Входим…');
 try{await callUsernameAuth('login',username,password);await startChat();}
 catch(error){showAuthError('Не удалось войти: '+error.message);}
 finally{$('loginBtn').disabled=false;}
};
$('avatarBtn').onclick=()=>$('avatarChange').click();
$('avatarChange').onchange=async e=>{const file=e.target.files?.[0];if(file)await saveAvatar(file);e.target.value='';};
$('logout').addEventListener('click',async()=>{if(channel)await supabase.removeChannel(channel);if(globalMessageChannel)await supabase.removeChannel(globalMessageChannel);await supabase.auth.signOut();session=null;location.reload();});
async function chooseFile(file){
 if(!file)return;
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)){notice('Поддерживаются JPG, PNG и WebP.');return;}
 if(file.size>8*1024*1024){notice('Фото должно быть меньше 8 МБ.');return;}
 selectedFile=file;$('previewImg').src=URL.createObjectURL(file);$('previewName').textContent=file.name;$('preview').classList.remove('hidden');
}
$('cameraBtn').onclick=()=>$('camera').click();$('galleryBtn').onclick=()=>$('gallery').click();
$('camera').onchange=e=>chooseFile(e.target.files?.[0]);$('gallery').onchange=e=>chooseFile(e.target.files?.[0]);
$('clearPhoto').onclick=()=>{selectedFile=null;$('preview').classList.add('hidden');$('camera').value='';$('gallery').value='';};
async function sendMessage(){
 const body=input.value.trim();if((!body&&!selectedFile)||!session||!activeConversation||Date.now()-lastSent<700)return;
 lastSent=Date.now();send.disabled=true;
 let media_url=null,media_type=null;
 if(selectedFile){
  const ext=selectedFile.type==='image/png'?'png':selectedFile.type==='image/webp'?'webp':'jpg';
  const path=session.user.id+'/'+Date.now()+'-'+crypto.randomUUID()+'.'+ext;
  const {error:uploadError}=await supabase.storage.from('svyaz-photos').upload(path,selectedFile,{contentType:selectedFile.type,upsert:false});
  if(uploadError){notice('Фото не загрузилось: '+uploadError.message);send.disabled=false;return;}
  media_url=supabase.storage.from('svyaz-photos').getPublicUrl(path).data.publicUrl;media_type=selectedFile.type;
 }
 const payload={conversation_id:activeConversation,sender_id:session.user.id,body:body||(selectedFile?'📷 Фото':''),media_url,media_type};
 const {data,error}=await supabase.from('svyaz_direct_messages').insert(payload).select('id,conversation_id,sender_id,body,media_url,media_type,created_at').single();
 if(error)notice('Не отправлено: '+error.message);
 else{addMessage(data);input.value='';input.style.height='44px';if(selectedFile)$('clearPhoto').click();await loadChats();}
 send.disabled=!activeConversation;input.focus();
}
send.addEventListener('click',sendMessage);
input.addEventListener('input',()=>{input.style.height='44px';input.style.height=Math.min(input.scrollHeight,110)+'px';});
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMessage();}});
const {data:{session:existing}}=await supabase.auth.getSession();
if(existing){session=existing;await startChat();$('avatarBtn').classList.remove('hidden');}
supabase.auth.onAuthStateChange((_event,newSession)=>{if(newSession&&!session){session=newSession;startChat();}});
window.addEventListener('beforeunload',()=>{if(channel)supabase.removeChannel(channel);if(globalMessageChannel)supabase.removeChannel(globalMessageChannel);});
