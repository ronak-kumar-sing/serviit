import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuthStore } from '@/store/authStore';
import { loginWithPhone, verifyOTPAndLogin, loginWithEmail, sendOTP } from '@/services/authService';
import { Loader2, Phone, Mail } from 'lucide-react';

// Phone login schema
const phoneLoginSchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter valid 10-digit phone number'),
});

// OTP verification schema
const otpSchema = z.object({
  otp: z.string().length(6, 'OTP must be 6 digits'),
});

// Email login schema
const emailLoginSchema = z.object({
  email: z.string().email('Enter valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type PhoneLoginForm = z.infer<typeof phoneLoginSchema>;
type OTPForm = z.infer<typeof otpSchema>;
type EmailLoginForm = z.infer<typeof emailLoginSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);
  const [showOTP, setShowOTP] = useState(false);
  const [otpId, setOtpId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [countdown, setCountdown] = useState(0);

  // Phone form
  const phoneForm = useForm<PhoneLoginForm>({
    resolver: zodResolver(phoneLoginSchema),
    defaultValues: { phone: '' },
  });

  // OTP form
  const otpForm = useForm<OTPForm>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: '' },
  });

  // Email form
  const emailForm = useForm<EmailLoginForm>({
    resolver: zodResolver(emailLoginSchema),
    defaultValues: { email: '', password: '' },
  });

  // Handle phone number submission (send OTP)
  const onPhoneSubmit = async (data: PhoneLoginForm) => {
    setIsLoading(true);
    try {
      const response = await loginWithPhone(data.phone);
      setOtpId(response.data.otpId);
      setPhoneNumber(data.phone);
      setShowOTP(true);
      setCountdown(60);
      
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      toast.success('OTP sent to your phone');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to send OTP');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle OTP verification
  const onOTPSubmit = async (data: OTPForm) => {
    setIsLoading(true);
    try {
      const response = await verifyOTPAndLogin(phoneNumber, data.otp, otpId);
      login(response.data.user, response.data.accessToken);
      toast.success('Login successful!');
      navigate('/dashboard');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Invalid OTP');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle email/password login
  const onEmailSubmit = async (data: EmailLoginForm) => {
    setIsLoading(true);
    try {
      const response = await loginWithEmail(data.email, data.password);
      login(response.data.user, response.data.accessToken);
      toast.success('Login successful!');
      navigate('/dashboard');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Invalid credentials');
    } finally {
      setIsLoading(false);
    }
  };

  // Resend OTP
  const handleResendOTP = async () => {
    if (countdown > 0) return;
    
    setIsLoading(true);
    try {
      const response = await sendOTP(phoneNumber);
      setOtpId(response.data.otpId);
      setCountdown(60);
      
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      toast.success('OTP resent successfully');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to resend OTP');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">Welcome back</CardTitle>
          <CardDescription className="text-center">
            Login to your Serviit account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="phone" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="phone" className="flex items-center gap-2">
                <Phone className="h-4 w-4" />
                Phone
              </TabsTrigger>
              <TabsTrigger value="email" className="flex items-center gap-2">
                <Mail className="h-4 w-4" />
                Email
              </TabsTrigger>
            </TabsList>

            {/* Phone Login Tab */}
            <TabsContent value="phone" className="space-y-4">
              {!showOTP ? (
                <form onSubmit={phoneForm.handleSubmit(onPhoneSubmit)} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone Number</Label>
                    <Input
                      id="phone"
                      placeholder="9876543210"
                      {...phoneForm.register('phone')}
                      disabled={isLoading}
                    />
                    {phoneForm.formState.errors.phone && (
                      <p className="text-sm text-red-500">{phoneForm.formState.errors.phone.message}</p>
                    )}
                  </div>
                  <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Send OTP
                  </Button>
                </form>
              ) : (
                <form onSubmit={otpForm.handleSubmit(onOTPSubmit)} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="otp">Enter OTP</Label>
                    <Input
                      id="otp"
                      placeholder="123456"
                      maxLength={6}
                      {...otpForm.register('otp')}
                      disabled={isLoading}
                    />
                    {otpForm.formState.errors.otp && (
                      <p className="text-sm text-red-500">{otpForm.formState.errors.otp.message}</p>
                    )}
                    <p className="text-sm text-slate-500">
                      OTP sent to {phoneNumber}
                    </p>
                  </div>
                  <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Verify & Login
                  </Button>
                  <div className="flex items-center justify-between text-sm">
                    <Button
                      type="button"
                      variant="link"
                      className="p-0 h-auto"
                      onClick={() => setShowOTP(false)}
                    >
                      Change number
                    </Button>
                    <Button
                      type="button"
                      variant="link"
                      className="p-0 h-auto"
                      onClick={handleResendOTP}
                      disabled={countdown > 0 || isLoading}
                    >
                      {countdown > 0 ? `Resend in ${countdown}s` : 'Resend OTP'}
                    </Button>
                  </div>
                </form>
              )}
            </TabsContent>

            {/* Email Login Tab */}
            <TabsContent value="email" className="space-y-4">
              <form onSubmit={emailForm.handleSubmit(onEmailSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    {...emailForm.register('email')}
                    disabled={isLoading}
                  />
                  {emailForm.formState.errors.email && (
                    <p className="text-sm text-red-500">{emailForm.formState.errors.email.message}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    {...emailForm.register('password')}
                    disabled={isLoading}
                  />
                  {emailForm.formState.errors.password && (
                    <p className="text-sm text-red-500">{emailForm.formState.errors.password.message}</p>
                  )}
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Login
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
        <CardFooter className="flex flex-col space-y-2">
          <div className="text-sm text-center text-slate-500">
            Don't have an account?{' '}
            <Link to="/signup" className="text-primary hover:underline font-medium">
              Sign up
            </Link>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
