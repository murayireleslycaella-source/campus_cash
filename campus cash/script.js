const { createApp } = Vue;
createApp({
    data() {
        return {
            users: [
                { id: "ADMIN001", name: "Admin User", email: "admin@campus.com", password: "admin123", role: "admin", balance: 0 },
                { id: "STU001", name: "Alice Johnson", email: "alice@campus.com", password: "alice123", role: "student", balance: 250 },
                { id: "STU002", name: "Bob Smith", email: "bob@campus.com", password: "bob123", role: "student", balance: 80 },
                { id: "STU003", name: "Carol Davis", email: "carol@campus.com", password: "carol123", role: "student", balance: 150 },
                { id: "ADM002", name: "Khamilla Ganza", email: "khamillaganza@gmail.com", password: "khamilla123", role: "admin", balance: 100 }
            ],
            transactions: [],
            logs: [],
            requests: [],
            currentUser: null,
            loginForm: { id: '', password: '' },
            signupForm: { name: '', email: '', id: '', password: '', confirmPassword: '' },
            transferForm: { email: '', amount: null },
            requestForm: { email: '', amount: null },
            authError: '',
            signupError: '',
            signupSuccess: '',
            transferMsg: '',
            transferSuccess: false,
            studentView: 'send'
        };
    },
    computed: {
        myTransactions() {
            if (!this.currentUser) return [];
            return this.transactions.filter(t => t.senderId === this.currentUser.id || t.receiverId === this.currentUser.id).slice().reverse();
        },
        incomingTransactions() {
            if (!this.currentUser) return [];
            return this.transactions.filter(t => t.receiverId === this.currentUser.id).slice().reverse();
        },
        totalReceived() {
            return this.incomingTransactions.reduce((sum, t) => sum + t.amount, 0);
        },
        totalPlatformFees() {
            return this.transactions.reduce((sum, t) => sum + (t.status === 'Success' ? t.fee : 0), 0);
        },
        failedTransfers() {
            return this.logs.filter(log => log.action === 'TRANSFER' && log.status === 'Failure');
        },
        myRequests() {
            if (!this.currentUser) return [];
            return this.requests.filter(r => r.fromUserId === this.currentUser.id || r.toUserId === this.currentUser.id).slice().reverse();
        },
        incomingRequests() {
            if (!this.currentUser) return [];
            return this.requests.filter(r => r.toUserId === this.currentUser.id && r.status === 'pending');
        }
    },
    created() {
        const storedUsers = localStorage.getItem('campusCashUsers');
        const storedTransactions = localStorage.getItem('campusCashTransactions');
        const storedLogs = localStorage.getItem('campusCashLogs');
        const storedRequests = localStorage.getItem('campusCashRequests');
        const storedCurrent = localStorage.getItem('campusCashCurrentUser');
        if (storedUsers && storedTransactions && storedLogs) {
            try {
                this.users = JSON.parse(storedUsers);
                this.transactions = JSON.parse(storedTransactions);
                this.logs = JSON.parse(storedLogs);
                this.requests = storedRequests ? JSON.parse(storedRequests) : [];
                const savedUser = storedCurrent ? JSON.parse(storedCurrent) : null;
                this.currentUser = this.users.find(u => savedUser && u.id === savedUser.id) || null;
            } catch (error) {
                console.warn('Storage read failed', error);
            }
        }
    },
    methods: {
        saveData() {
            localStorage.setItem('campusCashUsers', JSON.stringify(this.users));
            localStorage.setItem('campusCashTransactions', JSON.stringify(this.transactions));
            localStorage.setItem('campusCashLogs', JSON.stringify(this.logs));
            localStorage.setItem('campusCashRequests', JSON.stringify(this.requests));
            if (this.currentUser) {
                localStorage.setItem('campusCashCurrentUser', JSON.stringify({ id: this.currentUser.id }));
            } else {
                localStorage.removeItem('campusCashCurrentUser');
            }
        },
        login() {
            this.authError = '';
            const credential = this.loginForm.id.trim().toLowerCase();
            const user = this.users.find(u =>
                (u.email.toLowerCase() === credential || u.id.toLowerCase() === credential) &&
                u.password === this.loginForm.password
            );
            if (user) {
                this.currentUser = user;
                this.authError = '';
                this.logEvent(user.id, 'LOGIN', 'Login successful', 'Success');
                this.saveData();
            } else {
                this.authError = 'Invalid credentials';
                this.logEvent(this.loginForm.id || 'Unknown', 'LOGIN', 'Failed login attempt', 'Failure');
            }
        },
        signup() {
            this.signupError = '';
            this.signupSuccess = '';
            const name = this.signupForm.name.trim();
            const email = this.signupForm.email.trim().toLowerCase();
            const id = this.signupForm.id.trim().toUpperCase();
            const password = this.signupForm.password;
            const confirmPassword = this.signupForm.confirmPassword;
            if (!name || !email || !id || !password || !confirmPassword) {
                this.signupError = 'Please fill all fields.';
                return;
            }
            if (password !== confirmPassword) {
                this.signupError = 'Passwords do not match.';
                return;
            }
            if (this.users.some(u => u.email.toLowerCase() === email)) {
                this.signupError = 'Email already registered.';
                return;
            }
            if (this.users.some(u => u.id.toLowerCase() === id.toLowerCase())) {
                this.signupError = 'Student ID already registered.';
                return;
            }
            const newUser = { id, name, email, password, role: 'student', balance: 100 };
            this.users.push(newUser);
            this.logEvent(id, 'SIGNUP', `New student account created for ${name}`, 'Success');
            this.saveData();
            this.signupSuccess = 'Account created. You can now sign in.';
            this.signupForm = { name: '', email: '', id: '', password: '', confirmPassword: '' };
        },
        logout() {
            if (this.currentUser) {
                this.logEvent(this.currentUser.id, 'LOGOUT', 'User logged out', 'Success');
            }
            this.currentUser = null;
            this.transferForm = { email: '', amount: null };
            this.transferMsg = '';
            this.transferSuccess = false;
            this.saveData();
        },
        getFee(amount) {
            if (amount <= 10) return 0.5;
            if (amount <= 50) return amount * 0.05;
            if (amount <= 200) return amount * 0.04;
            const fee = amount * 0.03;
            return fee > 15 ? 15 : fee;
        },
        handleTransfer() {
            const amount = Number(this.transferForm.amount);
            const receiver = this.users.find(u => u.email.toLowerCase() === this.transferForm.email.trim().toLowerCase());
            const fee = this.getFee(amount);
            const total = amount + fee;
            if (Number.isNaN(amount) || amount < 1) {
                return this.failTransfer('Minimum transfer amount is $1.00');
            }
            if (!receiver) {
                return this.failTransfer('Receiver not found');
            }
            if (receiver.id === this.currentUser.id) {
                return this.failTransfer('You cannot send money to yourself');
            }
            if (this.currentUser.balance < total) {
                return this.failTransfer(`Insufficient balance. You need $${total.toFixed(2)}`);
            }
            this.currentUser.balance -= total;
            receiver.balance += amount;
            const txn = {
                id: this.transactions.length + 1,
                sender: this.currentUser.name,
                senderId: this.currentUser.id,
                receiver: receiver.name,
                receiverId: receiver.id,
                amount,
                fee,
                totalDeducted: total,
                timestamp: new Date().toLocaleString(),
                status: 'Success'
            };
            this.transactions.push(txn);
            this.logEvent(this.currentUser.id, 'TRANSFER', `Sent $${amount.toFixed(2)} to ${receiver.name}, fee $${fee.toFixed(2)}`, 'Success');
            this.logEvent(receiver.id, 'RECEIVED', `Received $${amount.toFixed(2)} from ${this.currentUser.name}`, 'Success');
            this.transferSuccess = true;
            this.transferMsg = `You sent $${amount.toFixed(2)}. Fee $${fee.toFixed(2)}. Total ${total.toFixed(2)}.`;
            this.transferForm = { email: '', amount: null };
            this.saveData();
        },
        failTransfer(message) {
            this.transferSuccess = false;
            this.transferMsg = message;
            this.logEvent(this.currentUser.id, 'TRANSFER', message, 'Failure');
        },
        requestMoney() {
            const amount = Number(this.requestForm.amount);
            const toUser = this.users.find(u => u.email.toLowerCase() === this.requestForm.email.trim().toLowerCase());
            if (Number.isNaN(amount) || amount < 1) {
                this.transferMsg = 'Minimum request amount is $1.00';
                this.transferSuccess = false;
                return;
            }
            if (!toUser) {
                this.transferMsg = 'Recipient not found';
                this.transferSuccess = false;
                return;
            }
            if (toUser.id === this.currentUser.id) {
                this.transferMsg = 'You cannot request money from yourself';
                this.transferSuccess = false;
                return;
            }
            const request = {
                requestId: this.requests.length + 1,
                fromUserId: this.currentUser.id,
                toUserId: toUser.id,
                amount,
                status: 'pending',
                timestamp: new Date().toLocaleString()
            };
            this.requests.push(request);
            this.logEvent(this.currentUser.id, 'REQUEST', `Requested $${amount.toFixed(2)} from ${toUser.name}`, 'Success');
            this.transferMsg = `Request sent to ${toUser.name}`;
            this.transferSuccess = true;
            this.requestForm = { email: '', amount: null };
            this.saveData();
        },
        acceptRequest(requestId) {
            const request = this.requests.find(r => r.requestId === requestId);
            if (!request || request.status !== 'pending') return;
            const sender = this.users.find(u => u.id === request.fromUserId);
            const receiver = this.users.find(u => u.id === request.toUserId);
            if (!sender || !receiver) return;
            const fee = this.getFee(request.amount);
            const total = request.amount + fee;
            if (sender.balance < total) {
                this.logEvent(sender.id, 'REQUEST_ACCEPT_FAILED', `Insufficient balance for request from ${receiver.name}`, 'Failure');
                return;
            }
            sender.balance -= total;
            receiver.balance += request.amount;
            request.status = 'accepted';
            const txn = {
                id: this.transactions.length + 1,
                sender: sender.name,
                senderId: sender.id,
                receiver: receiver.name,
                receiverId: receiver.id,
                amount: request.amount,
                fee,
                totalDeducted: total,
                timestamp: new Date().toLocaleString(),
                status: 'Success'
            };
            this.transactions.push(txn);
            this.logEvent(sender.id, 'TRANSFER', `Sent $${request.amount.toFixed(2)} to ${receiver.name} via request, fee $${fee.toFixed(2)}`, 'Success');
            this.logEvent(receiver.id, 'RECEIVED', `Received $${request.amount.toFixed(2)} from ${sender.name} via accepted request`, 'Success');
            this.saveData();
        },
        declineRequest(requestId) {
            const request = this.requests.find(r => r.requestId === requestId);
            if (request) {
                request.status = 'declined';
                this.logEvent(this.currentUser.id, 'REQUEST_DECLINE', `Declined request from ${this.users.find(u => u.id === request.fromUserId).name}`, 'Success');
                this.saveData();
            }
        },
        logEvent(userId, action, details, status) {
            this.logs.unshift({ timestamp: new Date().toLocaleString(), userId, action, details, status });
            this.saveData();
        }
    }
}).mount('#app');
