import { initializeApp } from "[https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js](https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js)";
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from "[https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js](https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js)";
import { getFirestore, doc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, collection, query, orderBy, serverTimestamp } from "[https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js](https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js)";

// --- Deployment Support Logic ---
// อย่าลืมใส่ Firebase Config ของคุณเองที่นี่เพื่อให้แอปทำงานได้
const defaultFirebaseConfig = {
    apiKey: "", 
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
};

const appId = typeof __app_id !== 'undefined' ? __app_id : 'tcas-portfolio-production';
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : defaultFirebaseConfig;
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

let app, db, auth, user = null;
let portfolioData = { profile: [], education: [], academic: [], leadership: [], certificates: [] };

window.currentTab = 'profile'; 
window.isUnlocked = false;
let systemPin = "1#3#"; 

// Viewport States
let scale = 0.55;
let translateX = 0;
let translateY = 0;
let isDragging = false;
let startX, startY;

const COLLECTIONS = {
    profile: { name: 'Profile', thai: 'ข้อมูลส่วนตัว', fields: ['firstNameTh', 'lastNameTh', 'nickname', 'schoolTh', 'targetFaculty', 'targetUniversity', 'phone', 'email', 'birthDate', 'quote', 'prefaceText', 'imageUrl'], icon: '👤', singleItem: true },
    education: { name: 'Education', thai: 'การศึกษา', fields: ['level', 'schoolName', 'major', 'gpa', 'year'], icon: '🎓' },
    academic: { name: 'Academic', thai: 'วิชาการ', fields: ['title', 'date', 'description', 'imageUrl'], icon: '📚' },
    leadership: { name: 'Leadership', thai: 'กิจกรรม', fields: ['title', 'date', 'description', 'imageUrl'], icon: '🤝' },
    certificates: { name: 'Certificates', thai: 'เกียรติบัตร', fields: ['title', 'imageUrl'], icon: '🏅' }
};

const LABELS = {
    firstNameTh: 'ชื่อจริง', lastNameTh: 'นามสกุล', nickname: 'ชื่อเล่น',
    schoolTh: 'โรงเรียน', targetFaculty: 'คณะเป้าหมาย', targetUniversity: 'มหาวิทยาลัยเป้าหมาย',
    phone: 'เบอร์โทร', email: 'อีเมล', birthDate: 'วันเกิด',
    quote: 'คติประจำใจ', prefaceText: 'เนื้อหาคำนำ', imageUrl: 'รูปภาพ',
    level: 'ระดับชั้น', schoolName: 'สถานศึกษา', major: 'แผนการเรียน', gpa: 'เกรดเฉลี่ย', year: 'ปีการศึกษา',
    title: 'หัวข้อ/ชื่อกิจกรรม', date: 'วันที่', description: 'รายละเอียด'
};

async function setupFirebase() {
    if (!firebaseConfig || !firebaseConfig.apiKey) {
        console.warn("Firebase Config is missing. App will run in Preview mode only.");
        renderA4();
        return;
    }
    try {
        app = initializeApp(firebaseConfig);
        db = getFirestore(app);
        auth = getAuth(app);
        
        if (initialAuthToken) {
            await signInWithCustomToken(auth, initialAuthToken);
        } else {
            await signInAnonymously(auth);
        }

        onAuthStateChanged(auth, (userData) => {
            user = userData;
            if (user) { loadPortfolioData(); }
        });
    } catch (error) { 
        console.error("Firebase Auth Error:", error); 
    }
}

function loadPortfolioData() {
    Object.keys(COLLECTIONS).forEach(key => {
        const q = query(collection(db, 'artifacts', appId, 'users', user.uid, key), orderBy('timestamp', 'desc'));
        onSnapshot(q, (snapshot) => {
            portfolioData[key] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            renderA4();
            if (window.isUnlocked) renderApp();
        }, (err) => console.error("Firestore Listen Error:", err));
    });
}

// --- View Controls ---
window.handleZoom = (e) => {
    scale = parseFloat(e.target.value);
    updateTransform();
};

window.resetView = () => {
    scale = 0.55; translateX = 0; translateY = 0;
    const slider = document.getElementById('zoomSlider');
    if(slider) slider.value = 0.55;
    updateTransform();
};

function updateTransform() {
    const el = document.getElementById('a4-wrapper');
    if (el) el.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;
}

window.startDrag = (e) => {
    if(e.target.closest('button') || e.target.closest('input')) return;
    isDragging = true;
    const pageX = e.pageX || (e.touches ? e.touches[0].pageX : 0);
    const pageY = e.pageY || (e.touches ? e.touches[0].pageY : 0);
    startX = pageX - translateX;
    startY = pageY - translateY;
    document.getElementById('preview-viewport').style.cursor = 'grabbing';
};

window.doDrag = (e) => {
    if (!isDragging) return;
    const pageX = e.pageX || (e.touches ? e.touches[0].pageX : 0);
    const pageY = e.pageY || (e.touches ? e.touches[0].pageY : 0);
    translateX = pageX - startX;
    translateY = pageY - startY;
    updateTransform();
};

window.stopDrag = () => {
    isDragging = false;
    document.getElementById('preview-viewport').style.cursor = 'grab';
};

// --- App Actions ---
window.submitPin = async () => {
    const input = document.getElementById('pin-input').value;
    if (input !== systemPin) return alert("รหัส PIN ไม่ถูกต้อง");
    window.isUnlocked = true;
    document.getElementById('pin-modal').classList.add('hidden');
    showDashboard();
};

function showDashboard() {
    document.getElementById('dashboard').classList.remove('hidden');
    document.getElementById('preview-section').classList.add('hidden');
    renderApp();
}

window.backToPreview = () => {
    document.getElementById('dashboard').classList.add('hidden');
    document.getElementById('preview-section').classList.remove('hidden');
    renderA4();
}

window.handleImageUpload = (input) => {
    if (input.files[0]) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.src = e.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const MAX_WIDTH = 800;
                const scaleSize = MAX_WIDTH / img.width;
                canvas.width = MAX_WIDTH;
                canvas.height = img.height * scaleSize;
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
                document.getElementById(input.dataset.urlInputId).value = dataUrl;
                document.getElementById(input.dataset.previewId).innerHTML = `<img src="${dataUrl}" class="h-40 rounded-xl shadow-lg border-2 border-ubu-primary">`;
            };
        };
        reader.readAsDataURL(input.files[0]);
    }
};

async function saveItem(e) {
    e.preventDefault();
    if(!user) return alert("คุณยังไม่ได้เข้าสู่ระบบหรือ Firebase ยังไม่พร้อม");
    const form = e.target;
    const type = form.dataset.itemType;
    const id = form.dataset.docId;
    const data = { timestamp: serverTimestamp() };
    COLLECTIONS[type].fields.forEach(f => data[f] = form.elements[f]?.value || '');
    
    try {
        if (id) {
            await updateDoc(doc(db, 'artifacts', appId, 'users', user.uid, type, id), data);
        } else if (COLLECTIONS[type].singleItem && portfolioData[type].length > 0) {
            await updateDoc(doc(db, 'artifacts', appId, 'users', user.uid, type, portfolioData[type][0].id), data);
        } else {
            await addDoc(collection(db, 'artifacts', appId, 'users', user.uid, type), data);
        }
        window.closeModal();
    } catch (err) {
        console.error("Save Error:", err);
        alert("ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจสอบสิทธิ์ Firebase");
    }
}

window.deleteItem = async (type, id) => { 
    if (confirm('คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลนี้?')) 
        await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, type, id)); 
};

window.closeModal = () => document.getElementById('modal').classList.add('hidden');
window.setTab = (t) => { window.currentTab = t; renderApp(); };

function renderApp() {
    const nav = document.getElementById('tabs-nav');
    const area = document.getElementById('content-area');
    const pData = portfolioData.profile[0] || {};
    document.getElementById('header-name').innerText = pData.firstNameTh ? `${pData.firstNameTh} ${pData.lastNameTh}` : 'TCAS Builder';
    
    nav.innerHTML = Object.keys(COLLECTIONS).map(k => `
        <button onclick="window.setTab('${k}')" class="whitespace-nowrap px-8 py-4 font-black transition-all border-b-4 ${k === window.currentTab ? 'border-ubu-primary text-ubu-secondary bg-ubu-primary/5' : 'border-transparent text-gray-400'}">
            ${COLLECTIONS[k].icon} ${COLLECTIONS[k].thai}
        </button>`).join('');

    area.innerHTML = (portfolioData[window.currentTab] || []).map(item => `
        <div class="bg-white p-5 rounded-[2rem] shadow-sm border border-gray-100 flex justify-between items-center group hover:shadow-xl transition-all">
            <div class="flex items-center gap-5">
                ${item.imageUrl ? `<img src="${item.imageUrl}" class="w-16 h-16 rounded-2xl object-cover shadow-sm">` : '<div class="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center text-gray-300">🖼️</div>'}
                <div>
                    <h3 class="font-black text-ubu-secondary text-lg">${item.title || item.schoolName || item.firstNameTh || 'ข้อมูล'}</h3>
                    <p class="text-xs font-bold text-gray-400 uppercase tracking-widest">${item.date || item.level || 'General Info'}</p>
                </div>
            </div>
            <div class="flex gap-3">
                <button onclick="window.openModal('${window.currentTab}', '${item.id}')" class="px-6 py-2.5 bg-gray-100 rounded-xl hover:bg-ubu-primary hover:text-ubu-secondary font-black transition-all">แก้ไข</button>
                <button onclick="window.deleteItem('${window.currentTab}', '${item.id}')" class="px-6 py-2.5 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white font-black transition-all">ลบ</button>
            </div>
        </div>`).join('') || '<div class="text-center py-20 bg-gray-50 rounded-[3rem] border-4 border-dashed border-gray-200 text-gray-400 font-bold">ยังไม่มีข้อมูล กดปุ่ม "+" เพื่อเริ่มสร้างผลงาน</div>';
}

window.openModal = (type, id = null) => {
    const modal = document.getElementById('modal');
    const form = document.getElementById('data-form');
    const config = COLLECTIONS[type];
    if (!id && config.singleItem && portfolioData[type].length > 0) id = portfolioData[type][0].id;
    
    const item = id ? portfolioData[type].find(i => i.id === id) : {};
    form.dataset.itemType = type; form.dataset.docId = id || '';
    document.getElementById('modal-title').innerText = id ? `แก้ไข${config.thai}` : `เพิ่ม${config.thai}`;
    
    let html = `<div class="grid grid-cols-1 md:grid-cols-2 gap-6">`;
    config.fields.forEach(f => {
        const val = item[f] || '';
        if (f === 'imageUrl') {
            html += `<div class="col-span-full bg-gray-50 p-8 rounded-[2.5rem] border-2 border-dashed border-gray-200 text-center">
                <label class="block text-sm font-black text-ubu-secondary mb-4">รูปภาพประกอบ (โปรไฟล์/กิจกรรม/เกียรติบัตร)</label>
                <input type="text" name="${f}" id="input-${f}" value="${val}" class="hidden">
                <input type="file" onchange="window.handleImageUpload(this)" data-url-input-id="input-${f}" data-preview-id="prev-${f}" class="file:bg-ubu-secondary file:text-white file:border-0 file:px-6 file:py-2 file:rounded-full file:font-black cursor-pointer text-sm font-bold text-gray-400">
                <div id="prev-${f}" class="mt-6 flex justify-center">${val ? `<img src="${val}" class="h-40 rounded-xl shadow-lg border-2 border-ubu-primary">` : ''}</div>
            </div>`;
        } else if (['prefaceText', 'description'].includes(f)) {
            html += `<div class="col-span-full">
                <label class="text-sm font-black text-ubu-secondary block mb-2">${LABELS[f]}</label>
                <textarea name="${f}" rows="5" class="w-full bg-gray-50 border-2 border-transparent focus:border-ubu-primary p-4 rounded-2xl outline-none transition-all shadow-inner">${val}</textarea>
            </div>`;
        } else {
            html += `<div>
                <label class="text-sm font-black text-ubu-secondary block mb-2">${LABELS[f]}</label>
                <input type="${f.includes('Date') ? 'date' : 'text'}" name="${f}" value="${val}" class="w-full bg-gray-50 border-2 border-transparent focus:border-ubu-primary p-4 rounded-2xl outline-none transition-all shadow-inner">
            </div>`;
        }
    });
    html += `</div><button type="submit" class="w-full bg-ubu-secondary text-white py-6 rounded-[2rem] mt-10 font-black text-xl hover:bg-ubu-accent shadow-2xl transition-all">บันทึกข้อมูลเข้าสู่ Cloud</button>`;
    form.innerHTML = html;
    form.onsubmit = saveItem;
    modal.classList.remove('hidden');
};

// --- Core Render Engine (10 Standard Pages) ---
function createPage(content) {
    return `<div class="a4-page w-[210mm] h-[297mm] bg-white shadow-[0_35px_60px_-15px_rgba(0,0,0,0.5)] mb-10 overflow-hidden relative border border-gray-100 flex-shrink-0">${content}</div>`;
}

function renderA4() {
    const p = portfolioData.profile[0] || {};
    const edu = portfolioData.education || [];
    const acad = portfolioData.academic || [];
    const lead = portfolioData.leadership || [];
    const cert = portfolioData.certificates || [];
    const img = p.imageUrl || '[https://placehold.co/600x800/003366/FFC600?text=YOUR+PHOTO](https://placehold.co/600x800/003366/FFC600?text=YOUR+PHOTO)';
    
    let pages = "";
    // Page 1: Cover
    pages += createPage(`
        <div class="h-full bg-ubu-secondary text-white relative flex flex-col items-center justify-center p-20 overflow-hidden">
            <div class="absolute -top-40 -right-40 w-96 h-96 bg-ubu-primary rounded-full blur-[100px] opacity-30"></div>
            <div class="z-10 text-center w-full">
                <div class="bg-ubu-primary text-ubu-secondary font-black px-6 py-2 rounded-full inline-block mb-6 tracking-[0.3em] uppercase text-sm">Portfolio 2024</div>
                <h1 class="text-[120px] font-black italic leading-[0.8] mb-12 tracking-tighter"><span class="text-ubu-primary">PORT</span><br>FOLIO</h1>
                <div class="w-80 h-[500px] bg-white rounded-[60px] mx-auto border-[15px] border-white shadow-2xl overflow-hidden -rotate-2">
                    <img src="${img}" class="w-full h-full object-cover">
                </div>
                <div class="mt-12">
                    <h2 class="text-5xl font-black mb-2">${p.firstNameTh || 'ชื่อ'} ${p.lastNameTh || 'นามสกุล'}</h2>
                    <p class="text-ubu-primary font-bold tracking-[0.5em] uppercase">${p.schoolTh || 'SCHOOL NAME'}</p>
                </div>
            </div>
        </div>
    `);

    // Page 2: Preface
    pages += createPage(`
        <div class="p-24 h-full flex flex-col justify-center items-center bg-white relative">
            <div class="absolute top-0 left-0 w-full h-4 bg-ubu-primary"></div>
            <h2 class="text-7xl font-black text-ubu-secondary mb-2">คำนำ</h2>
            <div class="w-20 h-2 bg-ubu-primary mb-12"></div>
            <div class="text-2xl leading-[2] text-gray-700 italic text-center whitespace-pre-line bg-gray-50 p-16 rounded-[4rem] border-l-[15px] border-ubu-primary shadow-inner">
                ${p.prefaceText || 'ข้าพเจ้าจัดทำเอกสารสะสมผลงานเล่มนี้ขึ้นเพื่อนำเสนอข้อมูลเกี่ยวกับประวัติส่วนตัว ทักษะ และกิจกรรมต่างๆ...'}
            </div>
            <div class="mt-20 text-center">
                <p class="font-black text-3xl text-ubu-secondary">${p.firstNameTh || 'ชื่อ'} ${p.lastNameTh || 'นามสกุล'}</p>
                <p class="text-gray-400 font-bold mt-2 uppercase">ผู้จัดทำ</p>
            </div>
        </div>
    `);

    // Page 3: Profile
    pages += createPage(`
        <div class="p-20 h-full bg-gray-50">
            <div class="flex items-end justify-between mb-16">
                <div>
                    <h2 class="text-6xl font-black text-ubu-secondary italic">PROFILE</h2>
                    <p class="text-ubu-primary font-black tracking-widest uppercase">ประวัติส่วนตัว</p>
                </div>
                <div class="w-32 h-3 bg-ubu-primary rounded-full"></div>
            </div>
            <div class="grid grid-cols-12 gap-12 h-full">
                <div class="col-span-4 flex flex-col gap-8">
                    <div class="aspect-[3/4] rounded-[3rem] overflow-hidden border-[10px] border-white shadow-2xl">
                        <img src="${img}" class="w-full h-full object-cover">
                    </div>
                    <div class="bg-ubu-secondary p-8 rounded-[3rem] text-white shadow-xl">
                        <h4 class="text-ubu-primary font-black mb-4 border-b border-white/10 pb-2 uppercase tracking-tighter">Contact</h4>
                        <div class="space-y-3 text-sm font-bold">
                            <p>📞 ${p.phone || '-'}</p>
                            <p>📧 ${p.email || '-'}</p>
                            <p>🎂 ${p.birthDate || '-'}</p>
                        </div>
                    </div>
                </div>
                <div class="col-span-8 space-y-8">
                    <div class="bg-white p-10 rounded-[3rem] shadow-sm border border-gray-100">
                        <h3 class="text-2xl font-black text-ubu-secondary mb-6 flex items-center gap-3">
                            <span class="w-2 h-8 bg-ubu-primary rounded-full"></span> ข้อมูลทั่วไป
                        </h3>
                        <div class="grid grid-cols-2 gap-y-6 text-lg font-bold text-gray-600">
                            <p><span class="text-gray-300">ชื่อ:</span> ${p.firstNameTh || '-'}</p>
                            <p><span class="text-gray-300">สกุล:</span> ${p.lastNameTh || '-'}</p>
                            <p><span class="text-gray-300">ชื่อเล่น:</span> ${p.nickname || '-'}</p>
                            <p><span class="text-gray-300">เป้าหมาย:</span> ${p.targetFaculty || '-'}</p>
                        </div>
                    </div>
                    <div class="bg-ubu-primary p-12 rounded-[4rem] text-ubu-secondary italic font-black text-3xl shadow-xl shadow-ubu-primary/20 flex items-center justify-center text-center">
                        "${p.quote || 'No Pain, No Gain'}"
                    </div>
                </div>
            </div>
        </div>
    `);

    // Page 4: Education
    pages += createPage(`
        <div class="p-20 h-full bg-white relative">
            <h2 class="text-6xl font-black text-ubu-secondary mb-20 italic">EDUCATION</h2>
            <div class="relative pl-16 border-l-8 border-gray-100 space-y-16">
                ${edu.map(e => `
                    <div class="relative">
                        <div class="absolute -left-[108px] top-0 w-20 h-20 bg-ubu-secondary rounded-full flex items-center justify-center text-white font-black text-xl border-[10px] border-white shadow-xl">${e.year || ''}</div>
                        <div class="bg-gray-50 p-10 rounded-[3rem] border border-gray-100">
                            <h3 class="text-3xl font-black text-ubu-secondary mb-2">${e.level}</h3>
                            <p class="text-xl font-bold text-gray-500 mb-4">${e.schoolName}</p>
                            <div class="inline-block bg-ubu-primary px-6 py-2 rounded-full text-ubu-secondary font-black uppercase text-sm italic">GPAX: ${e.gpa || '-'}</div>
                        </div>
                    </div>
                `).join('') || '<div class="text-gray-200 text-3xl font-black text-center py-40">ไม่มีข้อมูลการศึกษา</div>'}
            </div>
        </div>
    `);

    // Pages 5-7: Activities (3 Pages)
    const allActs = [...acad, ...lead];
    for (let i = 0; i < 3; i++) {
        const acts = allActs.slice(i * 2, (i * 2) + 2);
        pages += createPage(`
            <div class="p-20 h-full bg-gray-50">
                <div class="flex justify-between items-center mb-12">
                    <h2 class="text-6xl font-black text-ubu-secondary italic">ACTIVITIES</h2>
                    <div class="text-ubu-primary font-black text-4xl">0${i+5}</div>
                </div>
                <div class="space-y-12">
                    ${acts.map(a => `
                        <div class="bg-white rounded-[4rem] overflow-hidden shadow-2xl flex h-[400px]">
                            <div class="w-1/2 bg-gray-200 overflow-hidden">
                                <img src="${a.imageUrl || '[https://placehold.co/600x600?text=Activity](https://placehold.co/600x600?text=Activity)'}" class="w-full h-full object-cover">
                            </div>
                            <div class="w-1/2 p-12 flex flex-col justify-center">
                                <div class="text-xs font-black bg-ubu-primary text-ubu-secondary px-4 py-1 rounded-full w-fit mb-6 uppercase italic">${a.date || 'DATE'}</div>
                                <h3 class="text-3xl font-black text-ubu-secondary mb-4 leading-tight">${a.title}</h3>
                                <p class="text-gray-500 text-lg line-clamp-4 leading-relaxed">${a.description || '-'}</p>
                            </div>
                        </div>
                    `).join('') || '<div class="h-[800px] border-8 border-dashed border-gray-200 rounded-[5rem] flex items-center justify-center text-gray-200 text-4xl font-black italic">Wait for Activity Data</div>'}
                </div>
            </div>
        `);
    }

    // Pages 8-10: Certificates (3 Pages)
    for (let i = 0; i < 3; i++) {
        const certs = cert.slice(i * 3, (i * 3) + 3);
        pages += createPage(`
            <div class="p-20 h-full bg-white">
                <h2 class="text-6xl font-black text-ubu-secondary mb-16 italic border-b-8 border-ubu-primary w-fit pb-4">CERTIFICATES</h2>
                <div class="grid grid-cols-1 gap-10">
                    ${certs.map(c => `
                        <div class="bg-gray-50 p-6 rounded-[3rem] border border-gray-100 flex items-center gap-8 shadow-sm">
                            <div class="w-1/2 aspect-video bg-white rounded-2xl overflow-hidden shadow-inner flex items-center justify-center">
                                <img src="${c.imageUrl || '[https://placehold.co/600x400?text=Certificate](https://placehold.co/600x400?text=Certificate)'}" class="w-full h-full object-contain">
                            </div>
                            <div class="w-1/2">
                                <h4 class="text-2xl font-black text-ubu-secondary leading-tight">${c.title}</h4>
                                <p class="text-ubu-primary font-bold mt-2 uppercase tracking-tighter text-xs italic">Achievement</p>
                            </div>
                        </div>
                    `).join('') || '<div class="h-[700px] border-8 border-dashed border-gray-100 rounded-[5rem] flex items-center justify-center text-gray-200 text-3xl font-black uppercase">No Certificates Yet</div>'}
                </div>
            </div>
        `);
    }

    const wrapper = document.getElementById('a4-wrapper');
    if(wrapper) wrapper.innerHTML = pages;
}

window.onload = () => {
    setupFirebase();
    window.resetView();
};
