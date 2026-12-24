class QuestionQueue {
    constructor(run, onError) {
        this.run = run;
        this.onError = onError;
        this.waiting = [];
        this.turns = new Map();
    }

    begin(id) {
        if (this.closed || !id || this.turns.has(id)) return;
        this.latest = { id, at: Date.now() };
        this.turns.set(id, this.latest);
        this.onBegin?.(this.latest);
        if (this.turns.size > 32) this.turns.delete(this.turns.keys().next().value);
    }

    commit(id, text) {
        if (this.closed || !id) return;
        this.begin(id);
        const turn = this.turns.get(id);
        if (turn.ready) return;
        turn.text = text;
        turn.ready = true;
        this.enqueue(turn);
    }

    reserve(nextId) {
        const turn = nextId ? this.turns.get(nextId) : this.latest;
        if (this.closed || !turn || Date.now() - turn.at > 90000) throw new Error('Ask a question first, then attach your screen.');
        if ((this.preview && !nextId) || turn.image || (this.current === turn && turn.withImage)) throw new Error('Finish the current screenshot first.');
        this.preview = turn;
        this.pump();
        return { late: !!turn.started, questionId: turn.id, at: turn.at };
    }

    release(image) {
        const turn = this.preview;
        if (!turn || this.closed) return false;
        this.preview = null;
        if (image) turn.image = image;
        if (turn.ready && (!turn.started || image)) this.enqueue(turn);
        this.pump();
        return true;
    }

    discardScreens() {
        for (const turn of [...this.waiting, ...this.turns.values()]) delete turn.image;
        this.waiting = this.waiting.filter(turn => !turn.started);
        this.release();
    }

    enqueue(turn) {
        if (!this.waiting.includes(turn)) this.waiting.push(turn);
        if (this.waiting.length > 8) {
            const index = this.waiting.findIndex(t => !t.image && t !== this.preview);
            if (index >= 0) this.waiting.splice(index, 1);
            this.onError(new Error('Answers are falling behind. Try a faster model.'));
        }
        this.pump();
    }

    async pump() {
        if (this.current || this.closed || !this.waiting.length || this.waiting[0] === this.preview) return;
        const turn = this.current = this.waiting.shift();
        const image = turn.image;
        delete turn.image;
        turn.refining = !!turn.started && !!image;
        turn.started = true;
        turn.withImage = !!image;
        try {
            if (turn.text !== '' || image) await this.run(turn, image);
        } catch (error) {
            if (!this.closed) this.onError(error);
        } finally {
            this.current = null;
            this.pump();
        }
    }

    close() {
        this.closed = true;
        this.waiting.length = 0;
        this.turns.clear();
        this.latest = this.preview = null;
    }
}

module.exports = { QuestionQueue };
