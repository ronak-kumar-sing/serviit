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
import { sendOTP, verifyOTP, registerWithPhone, registerWithEmail } from '@/services/authService';
import { Loader2, User, Briefcase, Phone, Mail } from 'lucide-react';

// Step 1: Phone verification schema
const phoneSchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter valid 10-digit phone number'),
});

// Step 2: OTP verification schema
const otpSchema = z.object({
  otp: z.string().length(6, 'OTP must be 6 digits'),
});

// Step 3: Registration details schema (phone)
const phoneRegistrationSchema = z.object({
  firstName: z.string().min(2, 'First name must be at least 2 characters').max(50),
  lastName: z.string().min(2, 'Last name must be at least 2 characters').max(50),
  role: z.enum(['customer', 'provider']),
});

// Step 3: Registration details schema (email)
const emailRegistrationSchema = z.object({
  firstName: z.string().min(2, 'First name must be at least 2 characters').max(50),
  lastName: z.string().min(2, 'Last name must be at least 2 characters').max(50),
  email: z.string().email('Enter valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, 'Password must contain uppercase, lowercase, and number'),
  role: z.enum(['customer', 'provider']),
});

type PhoneForm = z.infer<typeof phoneSchema>;
type OTPForm = z.infer<typeof otpSchema>;
type PhoneRegistrationForm = z.infer<typeof phoneRegistrationSchema>;
type EmailRegistrationForm = z.infer<typeof emailRegistrationSchema>;

export default function SignupPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState(1); // 1: phone, 2: OTP, 3: details
  const [otpId, setOtpId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [signupMethod, setSignupMethod] = useState<'phone' | 'email'>('phone');
  const [selectedRole, setSelectedRole] = useState<'customer' | 'provider'>('customer');

  // Forms
  const phoneForm = useForm<PhoneForm>({
    resolver: zodResolver(phoneSchema),
    defaultValues: { phone: '' },
  });

  const otpForm = useForm<OTPForm>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: '' },
  });

  const phoneRegForm = useForm<PhoneRegistrationForm>({
    resolver: zodResolver(phoneRegistrationSchema),
    defaultValues: { firstName: '', lastName: '', role: 'customer' },
  });

  const emailRegForm = useForm<EmailRegistrationForm>({
    resolver: zodResolver(emailRegistrationSchema),
    defaultValues: { firstName: '', lastName: '', email: '', password: '', role: 'customer' },
  });

  // Step 1: Send OTP
  const onPhoneSubmit = async (data: PhoneForm) => {
    setIsLoading(true);
    try {
      const response = await sendOTP(data.phone);
      setOtpId(response.data.otpId);
      setPhoneNumber(data.phone);
      setStep(2);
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

  // Step 2: Verify OTP
  const onOTPSubmit = async (data: OTPForm) => {
    setIsLoading(true);
    try {
      await verifyOTP(phoneNumber, data.otp, otpId);
      setStep(3);
      toast.success('Phone verified successfully');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Invalid OTP');
    } finally {
      setIsLoading(false);
    }
  };

  // Step 3: Complete registration (phone)
  const onPhoneRegistrationSubmit = async (data: PhoneRegistrationForm) => {
    setIsLoading(true);
    try {
      const response = await registerWithPhone({
        phone: phoneNumber,
        firstName: data.firstName,
        lastName: data.lastName,
        role: data.role,
        otpId,
      });
      login(response.data.user, response.data.accessToken);
      toast.success('Account created successfully!');
      navigate('/dashboard');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  // Step 3: Complete registration (email)
  const onEmailRegistrationSubmit = async (data: EmailRegistrationForm) => {
    setIsLoading(true);
    try {
      const response = await registerWithEmail({
        phone: phoneNumber,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        password: data.password,
        role: data.role,
        otpId,
      });
      login(response.data.user, response.data.accessToken);
      toast.success('Account created successfully!');
      navigate('/dashboard');
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Registration failed');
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
          <CardTitle className="text-2xl font-bold text-center">Create an account</CardTitle>
          <CardDescription className="text-center">
            {step === 1 && 'Enter your phone number to get started'}
            {step === 2 && 'Enter the OTP sent to your phone'}
            {step === 3 && 'Complete your profile'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Step 1: Phone Number */}
          {step === 1 && (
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
                <p className="text-xs text-slate-500">We'll send you a verification code</p>
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                <Phone className="mr-2 h-4 w-4" />
                Send OTP
              </Button>
            </form>
          )}

          {/* Step 2: OTP Verification */}
          {step === 2 && (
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
                <p className="text-sm text-slate-500">OTP sent to {phoneNumber}</p>
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Verify OTP
              </Button>
              <div className="flex items-center justify-between text-sm">
                <Button
                  type="button"
                  variant="link"
                  className="p-0 h-auto"
                  onClick={() => setStep(1)}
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

          {/* Step 3: Registration Details */}
          {step === 3 && (
            <Tabs value={signupMethod} onValueChange={(v) => setSignupMethod(v as 'phone' | 'email')} className="w-full">
              <TabsList className="grid w-full grid-cols-2 mb-6">
                <TabsTrigger value="phone">Phone Only</TabsTrigger>
                <TabsTrigger value="email">Add Email & Password</TabsTrigger>
              </TabsList>

              {/* Phone-only registration */}
              <TabsContent value="phone">
                <form onSubmit={phoneRegForm.handleSubmit(onPhoneRegistrationSubmit)} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">First Name</Label>
                    <Input
                      id="firstName"
                      placeholder="John"
                      {...phoneRegForm.register('firstName')}
                      disabled={isLoading}
                    />
                    {phoneRegForm.formState.errors.firstName && (
                      <p className="text-sm text-red-500">{phoneRegForm.formState.errors.firstName.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="lastName">Last Name</Label>
                    <Input
                      id="lastName"
                      placeholder="Doe"
                      {...phoneRegForm.register('lastName')}
                      disabled={isLoading}
                    />
                    {phoneRegForm.formState.errors.lastName && (
                      <p className="text-sm text-red-500">{phoneRegForm.formState.errors.lastName.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>I want to</Label>
                    <div className="grid grid-cols-2 gap-4">
                      <div
                        onClick={() => phoneRegForm.setValue('role', 'customer')}
                        className={`flex flex-col items-center gap-2 p-4 border-2 rounded-lg cursor-pointer transition-all ${
                          phoneRegForm.watch('role') === 'customer'
                            ? 'border-primary bg-primary/5'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <User className="h-6 w-6" />
                        <span className="font-medium text-sm">Hire Services</span>
                      </div>
                      <div
                        onClick={() => phoneRegForm.setValue('role', 'provider')}
                        className={`flex flex-col items-center gap-2 p-4 border-2 rounded-lg cursor-pointer transition-all ${
                          phoneRegForm.watch('role') === 'provider'
                            ? 'border-primary bg-primary/5'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <Briefcase className="h-6 w-6" />
                        <span className="font-medium text-sm">Offer Services</span>
                      </div>
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Create Account
                  </Button>
                </form>
              </TabsContent>

              {/* Email registration */}
              <TabsContent value="email">
                <form onSubmit={emailRegForm.handleSubmit(onEmailRegistrationSubmit)} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="emailFirstName">First Name</Label>
                    <Input
                      id="emailFirstName"
                      placeholder="John"
                      {...emailRegForm.register('firstName')}
                      disabled={isLoading}
                    />
                    {emailRegForm.formState.errors.firstName && (
                      <p className="text-sm text-red-500">{emailRegForm.formState.errors.firstName.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="emailLastName">Last Name</Label>
                    <Input
                      id="emailLastName"
                      placeholder="Doe"
                      {...emailRegForm.register('lastName')}
                      disabled={isLoading}
                    />
                    {emailRegForm.formState.errors.lastName && (
                      <p className="text-sm text-red-500">{emailRegForm.formState.errors.lastName.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="emailAddress">Email</Label>
                    <Input
                      id="emailAddress"
                      type="email"
                      placeholder="you@example.com"
                      {...emailRegForm.register('email')}
                      disabled={isLoading}
                    />
                    {emailRegForm.formState.errors.email && (
                      <p className="text-sm text-red-500">{emailRegForm.formState.errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="emailPassword">Password</Label>
                    <Input
                      id="emailPassword"
                      type="password"
                      placeholder="••••••••"
                      {...emailRegForm.register('password')}
                      disabled={isLoading}
                    />
                    {emailRegForm.formState.errors.password && (
                      <p className="text-sm text-red-500">{emailRegForm.formState.errors.password.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>I want to</Label>
                    <div className="grid grid-cols-2 gap-4">
                      <div
                        onClick={() => emailRegForm.setValue('role', 'customer')}
                        className={`flex flex-col items-center gap-2 p-4 border-2 rounded-lg cursor-pointer transition-all ${
                          emailRegForm.watch('role') === 'customer'
                            ? 'border-primary bg-primary/5'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <User className="h-6 w-6" />
                        <span className="font-medium text-sm">Hire Services</span>
                      </div>
                      <div
                        onClick={() => emailRegForm.setValue('role', 'provider')}
                        className={`flex flex-col items-center gap-2 p-4 border-2 rounded-lg cursor-pointer transition-all ${
                          emailRegForm.watch('role') === 'provider'
                            ? 'border-primary bg-primary/5'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <Briefcase className="h-6 w-6" />
                        <span className="font-medium text-sm">Offer Services</span>
                      </div>
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Create Account
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          )}
        </CardContent>
        <CardFooter className="flex flex-col space-y-2">
          <div className="text-sm text-center text-slate-500">
            Already have an account?{' '}
            <Link to="/login" className="text-primary hover:underline font-medium">
              Login
            </Link>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
