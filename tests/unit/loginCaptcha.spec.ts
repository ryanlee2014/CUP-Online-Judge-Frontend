import Login from "@/views/login.vue";

describe("登录页：验证码输错后", () => {
    const methods: any = (Login as any).options.methods;

    it("清空验证码框、换一张新图、光标回到验证码框，账号密码保留", () => {
        const focus = jest.fn();
        const ctx: any = {
            user_id: "u",
            password: "p",
            captcha: "abcd",
            captchaHash: 0.5,
            $refs: { captchaInput: { focus } },
            $nextTick: (fn: () => void) => fn()
        };
        ctx.refreshCaptcha = () => methods.refreshCaptcha.call(ctx);
        methods.resetCaptchaAfterFailure.call(ctx);
        expect(ctx.captcha).toBe("");
        expect(ctx.captchaHash).not.toBe(0.5);
        expect(focus).toHaveBeenCalled();
        expect(ctx.user_id).toBe("u");
        expect(ctx.password).toBe("p");
    });
});
